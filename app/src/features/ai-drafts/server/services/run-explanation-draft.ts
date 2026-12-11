import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { findBillDetailForAdmin } from "#src/features/bills/server/repositories/bill-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  buildBatchExplanationDraftPrompt,
  buildExplanationDraftPrompt,
  type DraftBillInput,
  formatDraftBillFacts,
  normalizeSourceText,
} from "../../shared/utils/build-draft-prompt.ts";
import { checkDraftOutput } from "../../shared/utils/draft-output.ts";
import type { ExplanationDraftGenerator } from "../explanation-draft-generator.ts";
import {
  type AiDraftRunMetrics,
  loadAiDraftWork,
  saveAiDraftFailed,
  saveAiDraftSucceeded,
} from "../repositories/ai-draft-repository.ts";

/** Workflow のステップの結果として返す、小さな値（本文は入れない）。 */
export type ExplanationDraftRunSummary = {
  status: "succeeded" | "failed" | "skipped";
  inputTokens: number | null;
  outputTokens: number | null;
};

/**
 * 1回の実行で、下書きを作って保存する。Workflow の1つのステップから呼ぶ。
 *
 * 1. 実行の記録と出典の本文を読む（実行中でなければ何もしない。やり直しで二重に作らないため）
 * 2. 議案の情報と出典から、プロンプトを組み立てる（まとめての実行の1件なら、会期の資料を
 *    前に置き、会期の資料を渡すときの決まりを足した組み立て方にする）
 * 3. 下書きを作らせる（generator。テストでは差し替える）
 * 4. 返ってきたものを確かめ、下書き（候補）として保存する。失敗なら、失敗を記録する
 * どちらの場合も、出典の本文を消す。使った量・費用・時間を記録する。
 * 下書きは解説の書きかけの版には写さない（管理者が見て取り込む）。公開もしない。
 */
export async function runExplanationDraft(
  db: Database,
  workflowInstanceId: string,
  generator: ExplanationDraftGenerator,
  clock: () => number = Date.now
): Promise<ExplanationDraftRunSummary> {
  const skipped: ExplanationDraftRunSummary = {
    status: "skipped",
    inputTokens: null,
    outputTokens: null,
  };
  const work = await loadAiDraftWork(db, workflowInstanceId);
  if (!work || work.run.status !== "running") {
    return skipped;
  }
  const fail = async (
    errorMessage: string,
    metrics?: AiDraftRunMetrics
  ): Promise<ExplanationDraftRunSummary> => {
    await saveAiDraftFailed(db, workflowInstanceId, { errorMessage, metrics });
    return {
      status: "failed",
      inputTokens: metrics?.usage?.inputTokens ?? null,
      outputTokens: metrics?.usage?.outputTokens ?? null,
    };
  };
  const { run, texts } = work;
  if (texts === null || texts.length !== run.sources.length) {
    return fail("出典の本文が残っていなかった");
  }
  const detail = await findBillDetailForAdmin(db, run.billId);
  if (!detail) {
    return fail("議案が見つからなかった");
  }
  const billInput: DraftBillInput = {
    bill: detail.bill,
    session: detail.session,
    steps: detail.steps,
  };
  const sources = run.sources.map((source, index) => ({
    source,
    text: texts[index],
  }));
  const prompt =
    run.batchId === null
      ? buildExplanationDraftPrompt(billInput, sources)
      : buildBatchExplanationDraftPrompt(billInput, sources);

  const startedAt = clock();
  const generation = await generator.generate(prompt);
  const metrics: AiDraftRunMetrics = {
    usage: generation.usage,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
    estimatedCostMicroUsd: generation.usage
      ? estimateAiCostMicroUsd(generator.modelId, generation.usage)
      : null,
  };
  if (!generation.ok) {
    return fail(generation.reason, metrics);
  }

  const checked = checkDraftOutput(generation.output, [
    formatDraftBillFacts(billInput),
    ...texts.map(normalizeSourceText),
  ]);
  if (!checked.ok) {
    return fail(
      `出力の検査で問題が見つかった（${checked.problems.join("・")}）`,
      metrics
    );
  }
  const saved = await saveAiDraftSucceeded(db, {
    workflowInstanceId,
    drafts: checked.drafts,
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
