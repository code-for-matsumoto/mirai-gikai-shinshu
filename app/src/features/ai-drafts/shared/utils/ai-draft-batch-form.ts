import { z } from "zod";
import {
  MAX_AI_DRAFT_BATCH_BILLS,
  MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH,
  MAX_AI_DRAFT_BATCH_SOURCES,
  MAX_AI_DRAFT_BATCH_TOTAL_SOURCE_TEXT_LENGTH,
} from "../types/ai-draft-batch-values.ts";
import { aiDraftSourcesSchema } from "./ai-draft-form.ts";

/*
 * 管理画面の「会期の議案の下書きをまとめて作らせる」フォームの検証。
 * 会期・対象の議案（チェックした ID）・会期の資料（名前などと本文）を受け取る。
 * 本文は下書きを作る間だけ使い、公開しない。
 */

const BILL_IDS_MESSAGE = "下書きを作る議案を1件以上選んでください";

export const aiDraftBatchStartFormSchema = z.object({
  sessionId: z.coerce
    .number({ error: "会期を選んでください" })
    .int({ error: "会期を選んでください" })
    .positive({ error: "会期を選んでください" }),
  billIds: z
    .array(
      z.coerce
        .number({ error: "選んだ議案を読めませんでした" })
        .int()
        .positive(),
      { error: BILL_IDS_MESSAGE }
    )
    .min(1, { error: BILL_IDS_MESSAGE })
    .max(MAX_AI_DRAFT_BATCH_BILLS, {
      error: `一度に選べるのは${MAX_AI_DRAFT_BATCH_BILLS}件までです（残りは、終わってからもう一度作らせてください）`,
    })
    .transform((ids) => [...new Set(ids)]),
  sources: aiDraftSourcesSchema({
    maxSources: MAX_AI_DRAFT_BATCH_SOURCES,
    maxTextLength: MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH,
    maxTotalLength: MAX_AI_DRAFT_BATCH_TOTAL_SOURCE_TEXT_LENGTH,
    totalHint:
      "県政の課題の説明など、議案に関わらない部分を除いて貼ってください",
  }),
});

export type AiDraftBatchStartInput = z.output<
  typeof aiDraftBatchStartFormSchema
>;

/** 会期を選ぶ（GET の `?session=`）。読めなければ undefined。 */
export const aiDraftBatchSessionQuerySchema = z.object({
  session: z.coerce.number().int().positive().optional().catch(undefined),
});
