import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { findAssemblySessionById } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  buildQuestionSummaryPrompt,
  normalizeMinutesText,
  type QuestionSummaryNoticeInput,
} from "../../shared/utils/build-question-summary-prompt.ts";
import { checkQuestionSummaryOutput } from "../../shared/utils/question-summary-output.ts";
import type { QuestionSummaryGenerator } from "../question-summary-generator.ts";
import { findQuestionSummaryById } from "../repositories/question-summary-repository.ts";
import {
  loadQuestionSummaryWork,
  type QuestionSummaryRunMetrics,
  saveQuestionSummaryRunFailed,
  saveQuestionSummaryRunSucceeded,
} from "../repositories/question-summary-run-repository.ts";
import { findPublishedNoticeForSummary } from "./admin-question-summaries.ts";

/** Workflow のステップの結果として返す、小さな値（本文は入れない）。 */
export type QuestionSummaryRunSummary = {
  status: "succeeded" | "failed" | "skipped";
  inputTokens: number | null;
  outputTokens: number | null;
};

/**
 * 1回の実行で、要約の下書きを作って保存する。Workflow の1つのステップから呼ぶ。
 *
 * 1. 実行の記録と会議録の本文を読む（実行中でなければ何もしない。やり直しで二重に作らないため）
 * 2. 会期といま公開している発言通告と会議録から、プロンプトを組み立てる
 * 3. 下書きを作らせる（generator。テストでは差し替える）
 * 4. 返ってきたものを確かめ、下書き（候補）として保存する。失敗なら、失敗を記録する
 * どちらの場合も、会議録の本文を消す。使った量・費用・時間を記録する。
 * 下書きは要約の書きかけの版には写さない（管理者が見て取り込む）。公開もしない。
 */
export async function runQuestionSummary(
  db: Database,
  workflowInstanceId: string,
  generator: QuestionSummaryGenerator,
  clock: () => number = Date.now
): Promise<QuestionSummaryRunSummary> {
  const skipped: QuestionSummaryRunSummary = {
    status: "skipped",
    inputTokens: null,
    outputTokens: null,
  };
  const work = await loadQuestionSummaryWork(db, workflowInstanceId);
  if (!work || work.run.status !== "running") {
    return skipped;
  }
  const fail = async (
    errorMessage: string,
    metrics?: QuestionSummaryRunMetrics
  ): Promise<QuestionSummaryRunSummary> => {
    await saveQuestionSummaryRunFailed(db, workflowInstanceId, {
      errorMessage,
      metrics,
    });
    return {
      status: "failed",
      inputTokens: metrics?.usage?.inputTokens ?? null,
      outputTokens: metrics?.usage?.outputTokens ?? null,
    };
  };
  const { run, text } = work;
  if (text === null) {
    return fail("会議録の本文が残っていなかった");
  }
  const summary = await findQuestionSummaryById(db, run.summaryId);
  const session = summary
    ? await findAssemblySessionById(db, summary.sessionId)
    : null;
  if (!summary || !session) {
    return fail("要約が見つからなかった");
  }
  const notice = await findPublishedNoticeForSummary(db, summary);
  const noticeInput: QuestionSummaryNoticeInput = {
    session,
    kind: summary.kind,
    speakingOn: notice?.speakingOn ?? null,
    speakerName: notice?.speakerName ?? summary.speakerName,
    factionLabel: notice?.factionLabel ?? null,
    topics: notice?.topics.map((topic) => topic.title) ?? [],
  };
  const prompt = buildQuestionSummaryPrompt(noticeInput, text);

  const startedAt = clock();
  const generation = await generator.generate(prompt);
  const metrics: QuestionSummaryRunMetrics = {
    usage: generation.usage,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
    estimatedCostMicroUsd: generation.usage
      ? estimateAiCostMicroUsd(generator.modelId, generation.usage)
      : null,
  };
  if (!generation.ok) {
    return fail(generation.reason, metrics);
  }
  const checked = checkQuestionSummaryOutput(generation.output, {
    minutesText: normalizeMinutesText(text),
    noticeTopics: noticeInput.topics,
    speakerName: noticeInput.speakerName,
  });
  if (!checked.ok) {
    return fail(
      `出力の検査で問題が見つかった（${checked.problems.join("・")}）`,
      metrics
    );
  }
  const saved = await saveQuestionSummaryRunSucceeded(db, {
    workflowInstanceId,
    items: checked.items,
    gaps: checked.gaps,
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
