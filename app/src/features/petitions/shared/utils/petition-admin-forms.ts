import { z } from "zod";
import { MAX_SELECTION } from "#src/features/admin/shared/utils/id-selection.ts";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { PETITION_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_INCOMPLETE_MESSAGE,
  checkedNumbersSchema,
  checklistFieldSchema,
  hasCheckedAll,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  PETITION_KINDS,
  PETITION_PUBLISH_STATUSES,
  PETITION_RESULTS,
  type PetitionResult,
} from "../types/petition-values.ts";

/*
 * 管理画面の請願・陳情の画面のフォームとクエリの検証。
 * フォームの値は文字列で届くので、空欄は null にし、日付は `YYYY-MM-DD` の形と暦を確かめる。
 */

/**
 * 一覧の絞り込み（URL のクエリ）。読めない値は「絞らない」にする
 * （手で URL を直したときに、画面をエラーにしないため）。
 */
export const petitionListQuerySchema = z.object({
  session: z.coerce.number().int().positive().optional().catch(undefined),
  status: z.enum(PETITION_PUBLISH_STATUSES).optional().catch(undefined),
  kind: z.enum(PETITION_KINDS).optional().catch(undefined),
});

export type PetitionListQuery = z.output<typeof petitionListQuerySchema>;

/** 絞り込みを、URL のクエリ（文字列の組）に戻す。指定のない項目は入れない。 */
export function toPetitionListQuery(
  query: PetitionListQuery
): Record<string, string> {
  const result: Record<string, string> = {};
  if (query.session !== undefined) result.session = String(query.session);
  if (query.status !== undefined) result.status = query.status;
  if (query.kind !== undefined) result.kind = query.kind;
  return result;
}

/** 空欄（空白だけを含む）を null にする。 */
function blankToNull(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

/** 1件の編集。受理番号・区分・会期は取り込みの鍵なので、ここでは変えない。 */
export const petitionEditFormSchema = z
  .object({
    title: z
      .string({ error: "件名を入れてください" })
      .trim()
      .min(1, { error: "件名を入れてください" })
      .max(500, { error: "件名は500文字までにしてください" }),
    committeeName: z.preprocess(
      blankToNull,
      z
        .string()
        .trim()
        .max(100, { error: "委員会の名前は100文字までにしてください" })
        .nullable()
    ),
    result: z.preprocess(
      blankToNull,
      z.enum(PETITION_RESULTS, { error: "結果を選んでください" }).nullable()
    ),
    decidedOn: z.preprocess(
      blankToNull,
      z
        .string()
        .refine(isIsoDate, { error: "日付は 2026-12-11 の形で入れてください" })
        .nullable()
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
    // 結果のないものに、決まった日はない（db/schema/petitions.ts の CHECK 制約と同じ）。
    if (value.decidedOn !== null && value.result === null) {
      ctx.addIssue({
        code: "custom",
        path: ["result"],
        message: "決まった日を入れたときは、結果も選んでください",
      });
    }
  });

export type PetitionEditInput = z.output<typeof petitionEditFormSchema>;

export type PetitionEditValues = {
  title: string;
  titleSetManually: boolean;
  committeeName: string | null;
  result: PetitionResult | null;
  decidedOn: string | null;
  sourceUrl: string;
};

/**
 * 検証した入力を、請願・陳情に書く値にする。
 * 件名をいまの値から変えたら、手で直した印（titleSetManually）を立てる
 * （私人の名前を「（個人名を省略）」に直したときなど。以後の取り込みで県議会の件名に戻さない）。
 * 立っている印は外さない。
 */
export function toPetitionEditValues(
  existing: { title: string; titleSetManually: boolean },
  input: PetitionEditInput
): PetitionEditValues {
  return {
    title: input.title,
    titleSetManually:
      existing.titleSetManually || input.title !== existing.title,
    committeeName: input.committeeName,
    result: input.result,
    decidedOn: input.decidedOn,
    sourceUrl: input.sourceUrl,
  };
}

export type PetitionPublishTarget =
  | { scope: "ids"; ids: number[] }
  | { scope: "session"; sessionId: number };

/**
 * 一覧の「まとめて公開」。押したボタン（op）で対象を分ける。
 * - selected: チェックしたもの（下書きのものだけを公開する）
 * - session_drafts: その会期の下書きを全部
 * 請願・陳情を公開するときに確かめる項目（PETITION_PUBLISH_CHECKLIST）の、
 * すべてにチェックしていること。対象を選んでいないときは、そちらの誤りだけを出す。
 */
export const petitionPublishFormSchema = z
  .object({
    op: z.enum(["selected", "session_drafts"], {
      error: "操作を読めませんでした",
    }),
    ids: z
      .array(z.coerce.number().int().positive())
      .max(MAX_SELECTION, {
        error: `一度に選べるのは${MAX_SELECTION}件までです`,
      })
      .default([]),
    sessionId: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.coerce.number().int().positive().optional()
    ),
    checklist: checkedNumbersSchema,
  })
  .superRefine((value, ctx) => {
    if (value.op === "selected" && value.ids.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ids"],
        message: "公開する請願・陳情を選んでください",
      });
      return;
    }
    if (value.op === "session_drafts" && value.sessionId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["sessionId"],
        message: "会期を選んでください",
      });
      return;
    }
    if (!hasCheckedAll(value.checklist, PETITION_PUBLISH_CHECKLIST)) {
      ctx.addIssue({
        code: "custom",
        path: ["checklist"],
        message: CHECKLIST_INCOMPLETE_MESSAGE,
      });
    }
  })
  .transform(
    (value): PetitionPublishTarget =>
      value.op === "session_drafts"
        ? { scope: "session", sessionId: value.sessionId as number }
        : { scope: "ids", ids: [...new Set(value.ids)] }
  );

/** 1件の画面の「公開する」。 */
export const petitionSinglePublishFormSchema = z.object({
  checklist: checklistFieldSchema(PETITION_PUBLISH_CHECKLIST),
});
