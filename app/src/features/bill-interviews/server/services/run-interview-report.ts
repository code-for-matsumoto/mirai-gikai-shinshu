import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import type { Database } from "#src/lib/database.ts";
import { buildInterviewReportPrompt } from "../../shared/utils/build-interview-report-prompt.ts";
import {
  computeInterviewReportStats,
  decideInterviewReportStart,
  materialLength,
} from "../../shared/utils/interview-report-material.ts";
import { checkInterviewReportOutput } from "../../shared/utils/interview-report-output.ts";
import type { InterviewReportGenerator } from "../interview-report-generator.ts";
import { findInterviewForAdmin } from "../repositories/interview-repository.ts";
import { findIncludedInterviewResponsesByIds } from "../repositories/interview-response-repository.ts";
import {
  findInterviewReportRunByInstance,
  type InterviewReportRunMetrics,
  saveInterviewReportRunFailed,
  saveInterviewReportRunSucceeded,
} from "../repositories/interview-report-run-repository.ts";

/** Workflow のステップの結果として返す、小さな値（本文は入れない）。 */
export type InterviewReportRunSummary = {
  status: "succeeded" | "failed" | "skipped";
  inputTokens: number | null;
  outputTokens: number | null;
};

/**
 * 1回の実行で、集計レポートを作って保存する。Workflow の1つのステップから呼ぶ。
 *
 * 1. 実行の記録を読む（実行中でなければ何もしない。やり直しで二重に作らないため。
 *    Workflow のインスタンスと実行の ID が合わなければ、何もしない）
 * 2. 起動したときに「含める」だった回答のうち、いまも「含める」のものだけを DB から読む
 *    （管理者が「含める」とした回答だけが材料。0件・上限を超えるなら作らない）
 * 3. 議案の情報・聞きたいこと・質問の柱・回答から、プロンプトを組み立てる
 * 4. レポートを作らせる（generator。テストでは差し替える）
 * 5. 返ってきたものを確かめ、件数・期間・立場ごとの数（DB から数える）と一緒に、レポートの
 *    書きかけの版として保存する。公開はしない。失敗なら、失敗を記録する
 * 使った量・費用・時間を記録する。回答・プロンプト・モデルが返した本文は、記録にも
 * 戻り値にも入れない。
 */
export async function runInterviewReport(
  db: Database,
  target: { workflowInstanceId: string; runId: number },
  generator: InterviewReportGenerator,
  clock: () => number = Date.now
): Promise<InterviewReportRunSummary> {
  const skipped: InterviewReportRunSummary = {
    status: "skipped",
    inputTokens: null,
    outputTokens: null,
  };
  const { workflowInstanceId } = target;
  const run = await findInterviewReportRunByInstance(db, workflowInstanceId);
  if (!run || run.id !== target.runId || run.status !== "running") {
    return skipped;
  }
  const fail = async (
    errorMessage: string,
    metrics?: InterviewReportRunMetrics
  ): Promise<InterviewReportRunSummary> => {
    await saveInterviewReportRunFailed(db, workflowInstanceId, {
      errorMessage,
      metrics,
    });
    return {
      status: "failed",
      inputTokens: metrics?.usage?.inputTokens ?? null,
      outputTokens: metrics?.usage?.outputTokens ?? null,
    };
  };
  const found = await findInterviewForAdmin(db, run.interviewId);
  if (!found) {
    return fail("インタビューが見つからなかった");
  }
  const responses = await findIncludedInterviewResponsesByIds(
    db,
    run.interviewId,
    run.responseIds
  );
  const length = materialLength(responses);
  const decision = decideInterviewReportStart({
    responseCount: responses.length,
    materialLength: length,
  });
  if (!decision.ok) {
    return fail(
      decision.reason === "no_responses"
        ? "材料にする「含める」の回答が残っていなかった"
        : "材料が多すぎた（回答の数か文字数が上限を超えた）"
    );
  }
  const stats = computeInterviewReportStats(responses);
  if (!stats) {
    return fail("材料にする「含める」の回答が残っていなかった");
  }
  const prompt = buildInterviewReportPrompt({
    sessionName: formatAssemblySessionName(found.session),
    billNumberLabel: formatBillNumber({
      series: found.bill.numberSeries,
      number: found.bill.number,
    }),
    billTitle: found.bill.title,
    goal: found.interview.goal,
    pillars: found.interview.pillars,
    responses,
  });

  const startedAt = clock();
  const generation = await generator.generate(prompt);
  const metrics: InterviewReportRunMetrics = {
    usage: generation.usage,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
    estimatedCostMicroUsd: generation.usage
      ? estimateAiCostMicroUsd(generator.modelId, generation.usage)
      : null,
  };
  if (!generation.ok) {
    return fail(generation.reason, metrics);
  }
  const checked = checkInterviewReportOutput(generation.output);
  if (!checked.ok) {
    return fail(
      `出力の検査で問題が見つかった（${checked.problems.join("・")}）`,
      metrics
    );
  }
  const saved = await saveInterviewReportRunSucceeded(db, {
    workflowInstanceId,
    content: checked.content,
    stats,
    responseIds: responses.map((response) => response.id),
    materialLength: length,
    metrics,
  });
  if (!saved) {
    return skipped;
  }
  return {
    status: "succeeded",
    inputTokens: generation.usage.inputTokens,
    outputTokens: generation.usage.outputTokens,
  };
}
