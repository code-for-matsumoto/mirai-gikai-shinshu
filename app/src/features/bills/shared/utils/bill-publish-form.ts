import { z } from "zod";
import { MAX_SELECTION } from "#src/features/admin/shared/utils/id-selection.ts";

/**
 * 議案の一覧の「まとめて公開」のフォーム。押したボタン（op）で対象を分ける。
 * - selected: チェックした議案（下書きのものだけを公開する）
 * - session_drafts: その会期の下書きを全部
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
  })
  .superRefine((value, ctx) => {
    if (value.op === "selected" && value.ids.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ids"],
        message: "公開する議案を選んでください",
      });
    }
    if (value.op === "session_drafts" && value.sessionId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["sessionId"],
        message: "会期を選んでください",
      });
    }
  })
  .transform(
    (value): BillPublishTarget =>
      value.op === "session_drafts"
        ? { scope: "session", sessionId: value.sessionId as number }
        : { scope: "ids", ids: [...new Set(value.ids)] }
  );
