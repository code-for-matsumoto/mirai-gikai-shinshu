import { db } from "void/db";
import { env } from "void/env";
import { defineWorkflow } from "void/workflows";
import { z } from "zod";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { readAiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { createInterviewReportGenerator } from "#src/features/bill-interviews/server/interview-report-generator.ts";
import { saveInterviewReportRunFailed } from "#src/features/bill-interviews/server/repositories/interview-report-run-repository.ts";
import { runInterviewReport } from "#src/features/bill-interviews/server/services/run-interview-report.ts";
import { INTERVIEW_REPORT_MODEL } from "#src/features/bill-interviews/shared/types/interview-report-values.ts";

/**
 * AI に、AI インタビューの集計レポートを作らせる（#89）。管理画面のレポートの画面で、管理者が
 * ボタンを押したときだけ起動する（自動では作らない）。
 *
 * - 引数は実行の ID だけ。材料（管理者が「含める」とした回答）は、ここで DB から読む。
 *   Workflow の引数とステップの結果は Cloudflare に残るので、回答の本文を入れない
 * - LLM を呼んで保存するまでを1つのステップにし、ステップはやり直さない（retries 0。
 *   AI SDK の maxRetries も 0）。二重に費用をかけないため
 * - できたレポートは、書きかけの版として保存するだけ。公開はしない
 */
export default defineWorkflow({
  params: z.object({ runId: z.number().int().positive() }),
  async run({ instanceId, payload }, step) {
    let summary: Awaited<ReturnType<typeof runInterviewReport>> | null = null;
    try {
      summary = await step.do(
        "レポートを作って保存する",
        { retries: { limit: 0, delay: "1 second" }, timeout: "15 minutes" },
        async () => {
          const availability = checkAiAvailability(env, INTERVIEW_REPORT_MODEL);
          if (!availability.available) {
            await saveInterviewReportRunFailed(db, instanceId, {
              errorMessage: `LLM の設定がない（${availability.missing.join(", ")}）`,
            });
            return {
              status: "failed" as const,
              inputTokens: null,
              outputTokens: null,
            };
          }
          const config = readAiGatewayConfig(env);
          return runInterviewReport(
            db,
            { workflowInstanceId: instanceId, runId: payload.runId },
            createInterviewReportGenerator(config)
          );
        }
      );
    } catch (error) {
      // エラーの文言には、DB に渡した値（回答の本文）が入ることがあるので、種類だけを残す。
      const kind = error instanceof Error ? error.name : typeof error;
      await step.do("失敗を記録する", () =>
        saveInterviewReportRunFailed(db, instanceId, {
          errorMessage: `レポートを作る処理が失敗した（${kind}）`,
        })
      );
    }
    return summary ?? { status: "failed" };
  },
});
