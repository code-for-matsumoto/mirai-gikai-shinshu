import { z } from "zod";
import { MAX_SELECTION } from "#src/features/admin/shared/utils/id-selection.ts";
import { BILL_ONLY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_INCOMPLETE_MESSAGE,
  checkedNumbersSchema,
  checklistFieldSchema,
  hasCheckedAll,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";

/**
 * 議案の一覧の「まとめて公開」のフォーム。押したボタン（op）で対象を分ける。
 * - selected: チェックした議案（下書きのものだけを公開する）
 * - session_drafts: その会期の下書きを全部
 *
 * 議案の基本情報だけを公開するときに確かめる項目（BILL_ONLY_PUBLISH_CHECKLIST）の、
 * すべてにチェックしていること。対象を選んでいないときは、そちらの誤りだけを出す。
 */
export type BillPublishTarget =
  | { scope: "ids"; ids: number[] }
  | { scope: "session"; sessionId: number };

export const billPublishFormSchema = z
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
        message: "公開する議案を選んでください",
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
    if (!hasCheckedAll(value.checklist, BILL_ONLY_PUBLISH_CHECKLIST)) {
      ctx.addIssue({
        code: "custom",
        path: ["checklist"],
        message: CHECKLIST_INCOMPLETE_MESSAGE,
      });
    }
  })
  .transform(
    (value): BillPublishTarget =>
      value.op === "session_drafts"
        ? { scope: "session", sessionId: value.sessionId as number }
        : { scope: "ids", ids: [...new Set(value.ids)] }
  );

/** 議案の編集の画面の「公開する」のフォーム（1件）。 */
export const billSinglePublishFormSchema = z.object({
  checklist: checklistFieldSchema(BILL_ONLY_PUBLISH_CHECKLIST),
});
