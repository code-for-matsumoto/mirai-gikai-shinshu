import { db } from "void/db";
import { env } from "void/env";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { readAiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { createQuestionSummaryGenerator } from "#src/features/question-summaries/server/question-summary-generator.ts";
import { saveQuestionSummaryRunFailed } from "#src/features/question-summaries/server/repositories/question-summary-run-repository.ts";
import { runQuestionSummary } from "#src/features/question-summaries/server/services/run-question-summary.ts";
import { QUESTION_SUMMARY_MODEL } from "#src/features/question-summaries/shared/types/question-summary-values.ts";

/**
 * AI に、一般質問・代表質問の1人分の要約の下書きを作らせる（#38）。管理画面の要約の画面から起動する。
 *
 * - 引数は要約の ID だけ。会議録の本文は、起動する前に DB（question_summary_source_texts）に置き、
 *   ここで読む。Workflow の引数とステップの結果は Cloudflare に残るので、本文を入れない
 * - LLM を呼んで保存するまでを1つのステップにし、ステップはやり直さない（retries 0）
 * - できた下書きは「候補」として保存するだけ。要約の書きかけの版には写さず、公開もしない
 * - 最後に、会議録の本文を必ず消す
 */
export default defineWorkflow({
  params: z.object({ summaryId: z.number().int().positive() }),
  async run({ instanceId }, step) {
    let summary: Awaited<ReturnType<typeof runQuestionSummary>> | null = null;
    try {
      summary = await step.do(
        "要約の下書きを作って保存する",
        { retries: { limit: 0, delay: "1 second" }, timeout: "15 minutes" },
        async () => {
          const availability = checkAiAvailability(env, QUESTION_SUMMARY_MODEL);
          if (!availability.available) {
            await saveQuestionSummaryRunFailed(db, instanceId, {
              errorMessage: `LLM の設定がない（${availability.missing.join(", ")}）`,
            });
            return {
              status: "failed" as const,
              inputTokens: null,
              outputTokens: null,
            };
          }
          const config = readAiGatewayConfig(env);
          return runQuestionSummary(
            db,
            instanceId,
            createQuestionSummaryGenerator(config)
          );
        }
      );
    } catch (error) {
      // エラーの文言には、DB に渡した値（本文）が入ることがあるので、種類だけを残す。
      const kind = error instanceof Error ? error.name : typeof error;
      await step.do("失敗を記録する", () =>
        saveQuestionSummaryRunFailed(db, instanceId, {
          errorMessage: `下書きを作る処理が失敗した（${kind}）`,
        })
      );
    }
    // 保存・失敗の記録で消しているが、念のためもう一度消す（実行中でなければ何もしない）。
    await step.do("会議録の本文を消す", () =>
      saveQuestionSummaryRunFailed(db, instanceId, {
        errorMessage: "処理が途中で止まった",
      })
    );
    return summary ?? { status: "failed" };
  },
});
