import { z } from "zod";
import { MAX_SELECTION } from "#src/features/admin/shared/utils/id-selection.ts";

/**
 * 「変更の候補」の画面のフォーム。会期ごとに1つのフォームで、押したボタン（op）で操作を分ける。
 * - apply_all: その会期の判断待ちの候補を全部反映する
 * - apply_selected / dismiss_selected: チェックした候補を反映する／反映しない
 * - apply_one:<候補の ID> / dismiss_one:<候補の ID>: その1件だけ
 */
export type CandidateDecision =
  | { action: "apply"; scope: "session"; sessionId: number }
  | { action: "apply" | "dismiss"; scope: "ids"; ids: number[] };

const OP_PATTERN =
  /^(apply_all|apply_selected|dismiss_selected|(apply|dismiss)_one:([1-9][0-9]*))$/;

export const candidateDecisionFormSchema = z
  .object({
    op: z
      .string({ error: "操作を読めませんでした" })
      .regex(OP_PATTERN, { error: "操作を読めませんでした" }),
    sessionId: z.coerce
      .number({ error: "会期を読めませんでした" })
      .int()
      .positive(),
    ids: z
      .array(z.coerce.number().int().positive())
      .max(MAX_SELECTION)
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (value.op === "apply_selected" && value.ids.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ids"],
        message: "反映する候補を選んでください",
      });
    }
    if (value.op === "dismiss_selected" && value.ids.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ids"],
        message: "反映しない候補を選んでください",
      });
    }
  })
  .transform((value): CandidateDecision => {
    if (value.op === "apply_all") {
      return { action: "apply", scope: "session", sessionId: value.sessionId };
    }
    if (value.op === "apply_selected" || value.op === "dismiss_selected") {
      return {
        action: value.op === "apply_selected" ? "apply" : "dismiss",
        scope: "ids",
        ids: [...new Set(value.ids)],
      };
    }
    const [, , kind, id] = OP_PATTERN.exec(value.op) ?? [];
    return {
      action: kind === "dismiss" ? "dismiss" : "apply",
      scope: "ids",
      ids: [Number(id)],
    };
  });

/** 「反映しない」の確認に出す件数。押したボタンとチェックから数える。 */
export function countDismissTargets(data: {
  op?: unknown;
  ids?: unknown;
}): number | null {
  if (typeof data.op !== "string") {
    return null;
  }
  if (data.op === "dismiss_selected") {
    return Array.isArray(data.ids) ? new Set(data.ids).size : 0;
  }
  return data.op.startsWith("dismiss_one:") ? 1 : null;
}
