import { z } from "zod";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  BILL_DELIBERATION_STEPS,
  BILL_KINDS,
  BILL_RESULTS,
  type BillDeliberationStep,
  type BillKind,
  type BillNumberSeries,
  type BillResult,
  COMMITTEE_STEPS,
  RESULT_STEPS,
} from "../types/bill-values.ts";

/**
 * 管理画面の議案の編集フォームの検証。フォームの値は文字列で届くので、
 * 空欄は null にし、日付は `YYYY-MM-DD` の形と暦を確かめる。
 * 画面の JavaScript から送ったとき（JSON）も、同じ文字列で届く。
 */

/** 空欄（空白だけを含む）を null にする。 */
function blankToNull(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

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
    .refine(isIsoDate, { error: "日付は 2026-12-11 の形で入れてください" })
    .nullable()
);

export const billEditFormSchema = z
  .object({
    title: z
      .string({ error: "件名を入れてください" })
      .trim()
      .min(1, { error: "件名を入れてください" })
      .max(500, { error: "件名は500文字までにしてください" }),
    kind: z.enum(BILL_KINDS, { error: "種類を選んでください" }),
    submittingCommittee: optionalText(100, "委員会の名前"),
    introducedOn: optionalDate,
    decidedOn: optionalDate,
    result: z.preprocess(
      blankToNull,
      z.enum(BILL_RESULTS, { error: "結果を選んでください" }).nullable()
    ),
    sourceUrl: z
      .string({ error: "出典の URL を入れてください" })
      .trim()
      .url({ error: "出典の URL を https:// から入れてください" })
      .startsWith("https://", {
        error: "出典の URL を https:// から入れてください",
      })
      .max(2000),
  })
  .superRefine((value, ctx) => {
    if (value.decidedOn !== null && value.result === null) {
      ctx.addIssue({
        code: "custom",
        path: ["result"],
        message: "議決日を入れたときは、結果も選んでください",
      });
    }
    if (value.decidedOn === null && value.result !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["decidedOn"],
        message: "結果を選んだときは、議決日も入れてください",
      });
    }
    if (
      value.introducedOn !== null &&
      value.decidedOn !== null &&
      value.decidedOn < value.introducedOn
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["decidedOn"],
        message: "議決日は上程日と同じか、それより後にしてください",
      });
    }
  });

export type BillEditInput = z.output<typeof billEditFormSchema>;

export type BillEditValues = {
  title: string;
  kind: BillKind;
  kindSetManually: boolean;
  submittingCommittee: string | null;
  introducedOn: string | null;
  decidedOn: string | null;
  result: BillResult | null;
  sourceUrl: string;
};

/**
 * 検証した入力を、議案に書く値にする。
 * - 種類をいまの値から変えたら、手で直した印（kindSetManually）を立てる。
 *   立っている印は外さない（取り込みで上書きされないままにする）
 * - 提出した委員会は、委員会提出議案のときだけ入れる
 */
export function toBillEditValues(
  existing: {
    numberSeries: BillNumberSeries;
    kind: BillKind;
    kindSetManually: boolean;
  },
  input: BillEditInput
): BillEditValues {
  return {
    title: input.title,
    kind: input.kind,
    kindSetManually: existing.kindSetManually || input.kind !== existing.kind,
    submittingCommittee:
      existing.numberSeries === "committee" ? input.submittingCommittee : null,
    introducedOn: input.introducedOn,
    decidedOn: input.decidedOn,
    result: input.result,
    sourceUrl: input.sourceUrl,
  };
}

/** 審議の経過の行の数の上限。 */
export const MAX_DELIBERATION_STEPS = 40;

const stepRowSchema = z.object({
  step: z.preprocess(
    blankToNull,
    z
      .enum(BILL_DELIBERATION_STEPS, { error: "段階を選んでください" })
      .nullable()
  ),
  occurredOn: optionalDate,
  committeeName: optionalText(100, "委員会の名前"),
  result: z.preprocess(
    blankToNull,
    z.enum(BILL_RESULTS, { error: "結果を選んでください" }).nullable()
  ),
});

type StepRow = z.output<typeof stepRowSchema>;

function isBlankRow(row: StepRow): boolean {
  return (
    row.step === null &&
    row.occurredOn === null &&
    row.committeeName === null &&
    row.result === null
  );
}

const committeeSteps: readonly BillDeliberationStep[] = COMMITTEE_STEPS;
const resultSteps: readonly BillDeliberationStep[] = RESULT_STEPS;

/**
 * 審議の経過の編集フォーム。すべて空の行は無視する。
 * 委員会の名前は付託と委員会採決のときだけ、結果は採決のときだけ入れる
 * （db/schema/bills.ts の CHECK 制約と同じ決まり）。
 */
export const deliberationStepsFormSchema = z
  .object({
    steps: z
      .array(stepRowSchema)
      .max(MAX_DELIBERATION_STEPS, {
        error: `審議の経過は${MAX_DELIBERATION_STEPS}行までにしてください`,
      })
      .default([]),
  })
  .superRefine(({ steps }, ctx) => {
    steps.forEach((row, index) => {
      if (isBlankRow(row)) {
        return;
      }
      const at = (field: string) => ["steps", index, field];
      if (row.step === null) {
        ctx.addIssue({
          code: "custom",
          path: at("step"),
          message: "段階を選んでください",
        });
        return;
      }
      if (row.occurredOn === null) {
        ctx.addIssue({
          code: "custom",
          path: at("occurredOn"),
          message: "日付を入れてください",
        });
      }
      const needsCommittee = committeeSteps.includes(row.step);
      if (needsCommittee && row.committeeName === null) {
        ctx.addIssue({
          code: "custom",
          path: at("committeeName"),
          message: "委員会の名前を入れてください",
        });
      }
      if (!needsCommittee && row.committeeName !== null) {
        ctx.addIssue({
          code: "custom",
          path: at("committeeName"),
          message: "委員会の名前は、委員会付託と委員会採決のときだけ入れます",
        });
      }
      const needsResult = resultSteps.includes(row.step);
      if (needsResult && row.result === null) {
        ctx.addIssue({
          code: "custom",
          path: at("result"),
          message: "結果を選んでください",
        });
      }
      if (!needsResult && row.result !== null) {
        ctx.addIssue({
          code: "custom",
          path: at("result"),
          message: "結果は、委員会採決と本会議採決のときだけ選びます",
        });
      }
    });
  })
  .transform(({ steps }) => ({
    steps: steps
      .filter((row) => !isBlankRow(row))
      .map((row) => ({
        step: row.step as BillDeliberationStep,
        occurredOn: row.occurredOn as string,
        committeeName: row.committeeName,
        result: row.result,
      })),
  }));
