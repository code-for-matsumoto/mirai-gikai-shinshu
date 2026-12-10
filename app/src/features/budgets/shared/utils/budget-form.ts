import { z } from "zod";
import {
  isIsoDate,
  toHalfWidthDigits,
} from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { checkedNumbersSchema } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  BUDGET_PROJECT_KINDS,
  BUDGET_STAGES,
  BUDGET_TEXT_LIMITS,
  type BudgetLineSection,
  type BudgetProjectKind,
  type BudgetStage,
  MAX_AMOUNT_THOUSAND_YEN,
  MAX_BUDGET_LINES_PER_SECTION,
  MAX_BUDGET_PROJECTS,
  MAX_BUDGET_SOURCES,
  MAX_FISCAL_YEAR,
  MIN_FISCAL_YEAR,
} from "../types/budget-values.ts";

/**
 * 管理画面の当初予算のフォームの検証。フォームの値は文字列で届く
 * （画面の JavaScript から送ったときも、同じ文字列）。
 *
 * - 金額は千円の単位の整数で入れる。県の資料の表（単位 千円）の数字を、そのまま写せるよう、
 *   カンマ・空白・全角の数字を受け付ける
 * - 行（歳出・歳入・主な事業・出典）は、すべての欄が空なら無視する。空の行を先に出しておくため
 */

/** 空欄（空白だけを含む）を null にする。 */
function blankToNull(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

/** 金額の欄の文字から、カンマ・空白を除き、全角の数字を半角にする。空なら null。 */
export function normalizeAmountText(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    return value;
  }
  const text = toHalfWidthDigits(value).replace(/[,，、\s]/g, "");
  return text === "" ? null : text;
}

const AMOUNT_FORMAT_MESSAGE =
  "金額は、千円の単位の数字で入れてください（例: 1,234,567）";

const optionalAmount = z.preprocess(
  normalizeAmountText,
  z
    .string({ error: AMOUNT_FORMAT_MESSAGE })
    .regex(/^\d+$/, { error: AMOUNT_FORMAT_MESSAGE })
    .transform(Number)
    .refine((value) => value <= MAX_AMOUNT_THOUSAND_YEN, {
      error: "金額のけたが多すぎます。千円の単位か確かめてください",
    })
    .nullable()
);

const optionalText = (max: number, label: string) =>
  z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .max(max, { error: `${label}は${max}文字までにしてください` })
      .nullable()
  );

const optionalDate = z.preprocess(
  blankToNull,
  z
    .string()
    .refine(isIsoDate, { error: "日付は 2026-02-05 の形で入れてください" })
    .nullable()
);

const optionalId = z.preprocess(
  blankToNull,
  z.coerce
    .number({ error: "選んだものを読めませんでした" })
    .int()
    .positive()
    .nullable()
);

/** 年度（西暦）。 */
const fiscalYearField = z.coerce
  .number({ error: "年度を西暦の数字で入れてください（例: 2026）" })
  .int({ error: "年度を西暦の数字で入れてください（例: 2026）" })
  .min(MIN_FISCAL_YEAR, {
    error: `年度は${MIN_FISCAL_YEAR}から${MAX_FISCAL_YEAR}の間で入れてください`,
  })
  .max(MAX_FISCAL_YEAR, {
    error: `年度は${MIN_FISCAL_YEAR}から${MAX_FISCAL_YEAR}の間で入れてください`,
  });

/** 年度を足すフォーム。 */
export const budgetCreateFormSchema = z.object({
  fiscalYear: z.preprocess(
    (value) =>
      typeof value === "string" ? toHalfWidthDigits(value).trim() : value,
    fiscalYearField
  ),
});

const lineRowSchema = z.object({
  name: optionalText(BUDGET_TEXT_LIMITS.lineName, "名前"),
  amountThousandYen: optionalAmount,
  previousAmountThousandYen: optionalAmount,
});

const projectRowSchema = z.object({
  name: optionalText(BUDGET_TEXT_LIMITS.projectName, "事業の名前"),
  kind: z.preprocess(
    blankToNull,
    z.enum(BUDGET_PROJECT_KINDS, { error: "区分を選んでください" }).nullable()
  ),
  amountThousandYen: optionalAmount,
  description: optionalText(
    BUDGET_TEXT_LIMITS.projectDescription,
    "ひとことの説明"
  ),
});

const sourceRowSchema = z.object({
  title: optionalText(BUDGET_TEXT_LIMITS.sourceTitle, "資料の名前"),
  url: optionalText(2000, "URL"),
  checkedOn: optionalDate,
});

type LineRow = z.output<typeof lineRowSchema>;
type ProjectRow = z.output<typeof projectRowSchema>;
type SourceRow = z.output<typeof sourceRowSchema>;

function isBlank(row: Record<string, unknown>): boolean {
  return Object.values(row).every((value) => value === null);
}

const rows = <T extends z.ZodType>(schema: T, max: number, label: string) =>
  z
    .array(schema)
    .max(max, { error: `${label}は${max}行までにしてください` })
    .default([]);

/** 公開している予算を保存するときに確かめる項目の印。下書きの保存では使わない。 */
const checklistField = checkedNumbersSchema;

export type BudgetLineValues = {
  name: string;
  amountThousandYen: number;
  previousAmountThousandYen: number | null;
};

export type BudgetProjectValues = {
  name: string;
  kind: BudgetProjectKind;
  amountThousandYen: number | null;
  description: string;
};

export type BudgetSourceValues = {
  title: string;
  url: string;
  checkedOn: string;
};

/** 保存する中身（年度を除く）。行は、入れた順に並ぶ。 */
export type BudgetContentValues = {
  stage: BudgetStage;
  asOfDate: string | null;
  totalThousandYen: number | null;
  previousTotalThousandYen: number | null;
  note: string | null;
  sessionId: number | null;
  lines: Record<BudgetLineSection, BudgetLineValues[]>;
  projects: BudgetProjectValues[];
  sources: BudgetSourceValues[];
  billIds: number[];
};

type Issue = { path: (string | number)[]; message: string };

function checkLineRows(
  field: "expenditures" | "revenues",
  items: LineRow[]
): Issue[] {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  items.forEach((row, index) => {
    if (isBlank(row)) {
      return;
    }
    const at = (name: string) => [field, index, name];
    if (row.name === null) {
      issues.push({ path: at("name"), message: "名前を入れてください" });
    } else if (seen.has(row.name)) {
      issues.push({
        path: at("name"),
        message: `「${row.name}」が2回入っています`,
      });
    } else {
      seen.add(row.name);
    }
    if (row.amountThousandYen === null) {
      issues.push({
        path: at("amountThousandYen"),
        message: "金額を入れてください",
      });
    }
  });
  return issues;
}

function checkProjectRows(items: ProjectRow[]): Issue[] {
  const issues: Issue[] = [];
  items.forEach((row, index) => {
    if (isBlank(row)) {
      return;
    }
    const at = (name: string) => ["projects", index, name];
    if (row.name === null) {
      issues.push({ path: at("name"), message: "事業の名前を入れてください" });
    }
    if (row.kind === null) {
      issues.push({ path: at("kind"), message: "区分を選んでください" });
    }
    if (row.description === null) {
      issues.push({
        path: at("description"),
        message: "ひとことの説明を、自分のことばで入れてください",
      });
    }
  });
  return issues;
}

function checkSourceRows(items: SourceRow[]): Issue[] {
  const issues: Issue[] = [];
  items.forEach((row, index) => {
    if (isBlank(row)) {
      return;
    }
    const at = (name: string) => ["sources", index, name];
    if (row.title === null) {
      issues.push({ path: at("title"), message: "資料の名前を入れてください" });
    }
    if (row.url === null) {
      issues.push({ path: at("url"), message: "URL を入れてください" });
    } else if (!isHttpsUrl(row.url)) {
      issues.push({
        path: at("url"),
        message: "URL を https:// から入れてください",
      });
    }
    if (row.checkedOn === null) {
      issues.push({
        path: at("checkedOn"),
        message: "確かめた日を入れてください",
      });
    }
  });
  return issues;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:" && value.startsWith("https://");
  } catch {
    return false;
  }
}

function toLines(items: LineRow[]): BudgetLineValues[] {
  return items
    .filter((row) => !isBlank(row))
    .map((row) => ({
      name: row.name as string,
      amountThousandYen: row.amountThousandYen as number,
      previousAmountThousandYen: row.previousAmountThousandYen,
    }));
}

/** 当初予算の編集のフォーム（1つのフォームで、すべての欄を保存する）。 */
export const budgetEditFormSchema = z
  .object({
    // 年度は、下書きの間だけ変えられる（公開したら URL が変わらないよう、action が無視する）。
    fiscalYear: z.preprocess((value) => {
      const blank = blankToNull(value);
      return typeof blank === "string"
        ? toHalfWidthDigits(blank).trim()
        : blank;
    }, fiscalYearField.nullable()),
    stage: z.enum(BUDGET_STAGES, {
      error: "いつの時点の数字かを選んでください",
    }),
    asOfDate: optionalDate,
    totalThousandYen: optionalAmount,
    previousTotalThousandYen: optionalAmount,
    note: optionalText(BUDGET_TEXT_LIMITS.note, "補足"),
    sessionId: optionalId,
    expenditures: rows(lineRowSchema, MAX_BUDGET_LINES_PER_SECTION, "歳出"),
    revenues: rows(lineRowSchema, MAX_BUDGET_LINES_PER_SECTION, "歳入"),
    projects: rows(projectRowSchema, MAX_BUDGET_PROJECTS, "主な事業"),
    sources: rows(sourceRowSchema, MAX_BUDGET_SOURCES, "出典"),
    billIds: z.preprocess(
      (value) =>
        value === undefined ? [] : Array.isArray(value) ? value : [value],
      z
        .array(
          z.coerce
            .number({ error: "選んだ議案を読めませんでした" })
            .int()
            .positive()
        )
        .max(200, { error: "関係する議案は200件までにしてください" })
    ),
    checklist: checklistField,
  })
  .superRefine((value, ctx) => {
    const issues = [
      ...checkLineRows("expenditures", value.expenditures),
      ...checkLineRows("revenues", value.revenues),
      ...checkProjectRows(value.projects),
      ...checkSourceRows(value.sources),
    ];
    for (const issue of issues) {
      ctx.addIssue({
        code: "custom",
        path: issue.path,
        message: issue.message,
      });
    }
  })
  .transform((value) => ({
    fiscalYear: value.fiscalYear,
    checklist: value.checklist,
    content: {
      stage: value.stage,
      asOfDate: value.asOfDate,
      totalThousandYen: value.totalThousandYen,
      previousTotalThousandYen: value.previousTotalThousandYen,
      note: value.note,
      sessionId: value.sessionId,
      lines: {
        expenditure: toLines(value.expenditures),
        revenue: toLines(value.revenues),
      },
      projects: value.projects
        .filter((row) => !isBlank(row))
        .map((row) => ({
          name: row.name as string,
          kind: row.kind as BudgetProjectKind,
          amountThousandYen: row.amountThousandYen,
          description: row.description as string,
        })),
      sources: value.sources
        .filter((row) => !isBlank(row))
        .map((row) => ({
          title: row.title as string,
          url: row.url as string,
          checkedOn: row.checkedOn as string,
        })),
      billIds: [...new Set(value.billIds)],
    } satisfies BudgetContentValues,
  }));

export type BudgetEditInput = z.output<typeof budgetEditFormSchema>;

/**
 * 画面に出す行の数。入っている行のあとに、空の行を出しておく
 * （画面の JavaScript がなくても、行を足して送れるように）。
 * 入っている行 + extra か、minimum の多い方。上限は max。
 */
export function formRowCount(
  filled: number,
  options: { minimum: number; extra: number; max: number }
): number {
  return Math.min(
    options.max,
    Math.max(options.minimum, filled + options.extra)
  );
}
