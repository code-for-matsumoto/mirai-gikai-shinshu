import { db } from "void/db";
import { env } from "void/env";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { readAiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { AI_DRAFT_MODEL } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import { createExplanationDraftGenerator } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import {
  findPendingAiDraftBatchBillIds,
  finishAiDraftBatch,
} from "#src/features/ai-drafts/server/repositories/ai-draft-batch-repository.ts";
import {
  type AiDraftBatchItemOutcome,
  failAiDraftBatchItem,
  runAiDraftBatchItem,
} from "#src/features/ai-drafts/server/services/ai-draft-batches.ts";

function errorKind(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/**
 * 会期の議案の解説（ふつう・くわしく）の下書きを、AI にまとめて作らせる。管理画面の
 * 「まとめて作らせる」（/admin/ai-drafts/batch）から起動する。
 *
 * - 引数はまとめての実行の ID だけ。会期の資料の本文は、起動する前に DB
 *   （ai_draft_batch_source_texts）に置き、議案ごとに読む。Workflow の引数とステップの結果は
 *   Cloudflare に残るので、本文を入れない（ステップの結果は件数と状態だけ）
 * - 議案を1件ずつ順に処理する。1件の「LLM を呼んで保存するまで」を1つのステップにし、
 *   ステップはやり直さない（retries 0。やり直すと二重に費用がかかるため）
 * - 1件が失敗しても次へ進む。次の議案の前に、管理者の「止める」と費用の目安の上限を確かめる
 * - できた下書きは議案ごとの「候補」として保存するだけ。解説の書きかけの版には写さず、公開もしない
 * - 最後に、資料の本文を必ず消す
 */
export default defineWorkflow({
  params: z.object({ batchId: z.number().int().positive() }),
  async run({ payload }, step) {
    const { batchId } = payload;
    let processed = 0;
    try {
      const missing = await step.do("LLM の設定を確かめる", async () => {
        const availability = checkAiAvailability(env, AI_DRAFT_MODEL);
        return availability.available ? null : availability.missing;
      });
      if (missing) {
        await step.do("設定がないことを記録する", () =>
          finishAiDraftBatch(db, batchId, {
            status: "failed",
            errorMessage: `LLM の設定がない（${missing.join(", ")}）`,
          })
        );
      } else {
        const billIds = await step.do("対象の議案を読む", () =>
          findPendingAiDraftBatchBillIds(db, batchId)
        );
        for (const billId of billIds) {
          let outcome: AiDraftBatchItemOutcome;
          try {
            outcome = await step.do(
              `議案 ${billId} の下書きを作って保存する`,
              // LLM を待つ時間は CPU の時間に入らない。出力が長いと数分かかる。
              {
                retries: { limit: 0, delay: "1 second" },
                timeout: "15 minutes",
              },
              () =>
                runAiDraftBatchItem(
                  db,
                  { batchId, billId },
                  // SDK の中でもやり直さない（外への fetch を、議案1件に1回までにする）。
                  createExplanationDraftGenerator(readAiGatewayConfig(env), {
                    maxRetries: 0,
                  })
                )
            );
          } catch (error) {
            // エラーの文言には、DB に渡した値（本文）が入ることがあるので、種類だけを残す。
            const kind = errorKind(error);
            outcome = await step.do(`議案 ${billId} の失敗を記録する`, () =>
              failAiDraftBatchItem(db, { batchId, billId, errorKind: kind })
            );
          }
          processed += 1;
          if (outcome.stop) {
            break;
          }
        }
        await step.do("まとめての実行を終える", () =>
          finishAiDraftBatch(db, batchId, { status: "succeeded" })
        );
      }
    } catch (error) {
      const kind = errorKind(error);
      await step.do("失敗を記録する", () =>
        finishAiDraftBatch(db, batchId, {
          status: "failed",
          errorMessage: `まとめて作る処理が失敗した（${kind}）`,
        })
      );
    }
    // 終えるときに消しているが、念のためもう一度消す（終わっていれば、本文を消すだけ）。
    await step.do("資料の本文を消す", () =>
      finishAiDraftBatch(db, batchId, {
        status: "failed",
        errorMessage: "処理が途中で止まった",
      })
    );
    return { batchId, processed };
  },
});
