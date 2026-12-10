import { db } from "void/db";
import { env } from "void/env";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { readAiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { AI_DRAFT_MODEL } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import { createExplanationDraftGenerator } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import { saveAiDraftFailed } from "#src/features/ai-drafts/server/repositories/ai-draft-repository.ts";
import { runExplanationDraft } from "#src/features/ai-drafts/server/services/run-explanation-draft.ts";

/**
 * AI に議案の解説（ふつう・くわしく）の下書きを作らせる（#34）。管理画面の解説の画面から起動する。
 *
 * - 引数は議案の ID だけ。出典の本文は、起動する前に DB（ai_draft_source_texts）に置き、
 *   ここで読む。Workflow の引数とステップの結果は Cloudflare に残るので、本文を入れない
 * - LLM を呼んで保存するまでを1つのステップにし、ステップはやり直さない（retries 0）。
 *   やり直すと、二重に費用がかかるため。失敗したら、管理者がもう一度起動する
 * - できた下書きは「候補」として保存するだけ。解説の書きかけの版には写さず、公開もしない
 * - 最後に、出典の本文を必ず消す
 */
export default defineWorkflow({
  params: z.object({ billId: z.number().int().positive() }),
  async run({ instanceId }, step) {
    let summary: Awaited<ReturnType<typeof runExplanationDraft>> | null = null;
    try {
      summary = await step.do(
        "下書きを作って保存する",
        // LLM を待つ時間は CPU の時間に入らない。出力が長いと数分かかる。
        { retries: { limit: 0, delay: "1 second" }, timeout: "15 minutes" },
        async () => {
          const availability = checkAiAvailability(env, AI_DRAFT_MODEL);
          if (!availability.available) {
            await saveAiDraftFailed(db, instanceId, {
              errorMessage: `LLM の設定がない（${availability.missing.join(", ")}）`,
            });
            return {
              status: "failed" as const,
              inputTokens: null,
              outputTokens: null,
            };
          }
          const config = readAiGatewayConfig(env);
          return runExplanationDraft(
            db,
            instanceId,
            createExplanationDraftGenerator(config)
          );
        }
      );
    } catch (error) {
      // エラーの文言には、DB に渡した値（本文）が入ることがあるので、種類だけを残す。
      const kind = error instanceof Error ? error.name : typeof error;
      await step.do("失敗を記録する", () =>
        saveAiDraftFailed(db, instanceId, {
          errorMessage: `下書きを作る処理が失敗した（${kind}）`,
        })
      );
    }
    // 保存・失敗の記録で消しているが、念のためもう一度消す（何もなければ何もしない）。
    await step.do("出典の本文を消す", () =>
      saveAiDraftFailed(db, instanceId, {
        errorMessage: "処理が途中で止まった",
      })
    );
    return summary ?? { status: "failed" };
  },
});
