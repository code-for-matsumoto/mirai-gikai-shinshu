import { z } from "zod";
import { ASSEMBLY_SESSION_KINDS } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type { SessionTerm } from "../types/assembly-site-pages.ts";

/** 一度に指定できる会期の数（Workflow の1回で読むページ数の上限に収まる数）。 */
export const MAX_IMPORT_TERMS = 4;

/** 会期を指す種別・年・月。API と Workflow の入力に使う。 */
export const sessionTermSchema = z.object({
  kind: z.enum(ASSEMBLY_SESSION_KINDS),
  year: z.number().int().min(1989).max(9999),
  month: z.number().int().min(1).max(12),
});

/** フォームの空欄（空文字）を「指定なし」にする。 */
function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

const termRowSchema = z.object({
  kind: z.enum(ASSEMBLY_SESSION_KINDS, {
    error: "定例会か臨時会を選んでください",
  }),
  year: z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: "年を選んでください" })
      .int()
      .min(1989, { error: "年は平成元年（1989年）より後にしてください" })
      .max(9999)
      .optional()
  ),
  month: z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: "月を選んでください" })
      .int()
      .min(1, { error: "月は1〜12にしてください" })
      .max(12, { error: "月は1〜12にしてください" })
      .optional()
  ),
});

type TermRow = z.infer<typeof termRowSchema>;

function isFilled(row: TermRow): boolean {
  return row.month !== undefined;
}

/**
 * 「会期を指定して読む」フォームの入力。行は MAX_IMPORT_TERMS まで並び、
 * 月を選んだ行だけを使う（空の行は無視する）。
 * 出力は、重複のない会期の一覧（1つ以上）。
 */
export const importTermsFormSchema = z
  .object({
    terms: z.array(termRowSchema).max(MAX_IMPORT_TERMS, {
      error: `会期は${MAX_IMPORT_TERMS}つまで指定できます`,
    }),
  })
  .superRefine(({ terms }, ctx) => {
    const filled = terms.filter(isFilled);
    if (filled.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["terms"],
        message: "読む会期を1つ以上指定してください（月を選びます）",
      });
      return;
    }
    const seen = new Set<string>();
    terms.forEach((row, index) => {
      if (!isFilled(row)) {
        return;
      }
      if (row.year === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["terms", index, "year"],
          message: "年を選んでください",
        });
        return;
      }
      const key = `${row.kind}-${row.year}-${row.month}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["terms", index, "month"],
          message: "同じ会期を2回指定しています",
        });
      }
      seen.add(key);
    });
  })
  .transform(({ terms }): { terms: SessionTerm[] } => ({
    terms: terms.filter(isFilled).map((row) => ({
      kind: row.kind,
      year: row.year as number,
      month: row.month as number,
    })),
  }));

/**
 * 年の選択肢（新しい順）。令和元年（2019年）から、今年まで。
 * 値は西暦、表示は和暦（「令和8年」）にする。
 */
export function importYearOptions(currentYear: number): number[] {
  const years: number[] = [];
  for (let year = currentYear; year >= 2019; year -= 1) {
    years.push(year);
  }
  return years;
}
