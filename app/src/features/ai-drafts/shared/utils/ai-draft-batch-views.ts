import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { activeRunCutoff } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type {
  AiDraftBatchItemStatus,
  AiDraftBatchStatus,
  AiDraftBatchStopReason,
  AiDraftMaterialCoverage,
} from "../types/ai-draft-batch-values.ts";
import { formatDuration, formatTokenCount } from "./ai-draft-views.ts";

/** まとめての実行の状態の表示名。 */
export const AI_DRAFT_BATCH_STATUS_LABELS: Record<AiDraftBatchStatus, string> =
  {
    running: "作成中",
    succeeded: "完了",
    failed: "失敗",
    stopped: "止めた",
  };

/** 止めた理由の表示名。 */
export const AI_DRAFT_BATCH_STOP_REASON_LABELS: Record<
  AiDraftBatchStopReason,
  string
> = {
  requested: "管理者が止めた",
  cost_limit: "費用の目安が上限に達した",
};

/** 資料に記述があるかの表示名。 */
export const AI_DRAFT_MATERIAL_COVERAGE_LABELS: Record<
  AiDraftMaterialCoverage,
  string
> = {
  found: "資料に記述あり",
  cited_not_found: "要確認（抜き出しが資料に見つからない）",
  none: "資料に記述なし",
};

/**
 * 議案ごとの状態の表示名。まだ作っていない議案は、まとめての実行が終わっていれば
 * 「作らなかった」（止めた・失敗した）、動いていれば「順番待ち」。
 */
export function batchItemStatusLabel(
  status: AiDraftBatchItemStatus,
  batchStatus: AiDraftBatchStatus
): string {
  switch (status) {
    case "pending":
      return batchStatus === "running" ? "順番待ち" : "作らなかった";
    case "running":
      return batchStatus === "running" ? "作成中" : "途中で終わった";
    case "succeeded":
      return "下書きあり";
    case "failed":
      return "失敗";
    case "skipped":
      return "飛ばした";
  }
}

function millisecondsBetween(fromIso: string, to: Date): number {
  return Math.max(0, to.getTime() - new Date(fromIso).getTime());
}

export type AiDraftBatchView = {
  id: number;
  status: AiDraftBatchStatus;
  statusLabel: string;
  stopReasonLabel: string | null;
  startedAt: string;
  actorName: string;
  modelId: string;
  sourceCount: number;
  sourceTextLength: number;
  targetCount: number;
  succeededCount: number;
  failedCount: number;
  skippedCount: number;
  /** まだ作っていない件数（実行中なら残り、終わっていれば作らなかった数）。 */
  remainingCount: number;
  inputTokens: string;
  outputTokens: string;
  cacheReadTokens: string;
  cost: string;
  costLimit: string;
  duration: string;
  stopRequested: { at: string; byName: string } | null;
  /** 実行中のまま、30分より長く進んでいない（止まっている可能性がある）。 */
  stalled: boolean;
  errorMessage: string | null;
};

/** まとめての実行の記録を、画面に出す形にする。本文は記録にないので、出すのは数と固定の文だけ。 */
export function toAiDraftBatchView(
  batch: {
    id: number;
    status: AiDraftBatchStatus;
    stopReason: AiDraftBatchStopReason | null;
    startedAt: string;
    lastProgressAt: string;
    finishedAt: string | null;
    actorName: string;
    modelId: string;
    sources: unknown[];
    sourceTextLength: number;
    targetCount: number;
    succeededCount: number;
    failedCount: number;
    skippedCount: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    estimatedCostMicroUsd: number;
    costLimitMicroUsd: number;
    stopRequestedAt: string | null;
    stopRequestedByName: string | null;
    errorMessage: string | null;
  },
  now: Date
): AiDraftBatchView {
  const done = batch.succeededCount + batch.failedCount + batch.skippedCount;
  return {
    id: batch.id,
    status: batch.status,
    statusLabel: AI_DRAFT_BATCH_STATUS_LABELS[batch.status],
    stopReasonLabel: batch.stopReason
      ? AI_DRAFT_BATCH_STOP_REASON_LABELS[batch.stopReason]
      : null,
    startedAt: batch.startedAt,
    actorName: batch.actorName,
    modelId: batch.modelId,
    sourceCount: batch.sources.length,
    sourceTextLength: batch.sourceTextLength,
    targetCount: batch.targetCount,
    succeededCount: batch.succeededCount,
    failedCount: batch.failedCount,
    skippedCount: batch.skippedCount,
    remainingCount: Math.max(0, batch.targetCount - done),
    inputTokens: formatTokenCount(batch.inputTokens),
    outputTokens: formatTokenCount(batch.outputTokens),
    cacheReadTokens: formatTokenCount(batch.cacheReadTokens),
    cost: formatMicroUsd(batch.estimatedCostMicroUsd),
    costLimit: formatMicroUsd(batch.costLimitMicroUsd),
    duration: formatDuration(
      millisecondsBetween(
        batch.startedAt,
        batch.finishedAt ? new Date(batch.finishedAt) : now
      )
    ),
    stopRequested:
      batch.stopRequestedAt && batch.stopRequestedByName
        ? { at: batch.stopRequestedAt, byName: batch.stopRequestedByName }
        : null,
    stalled:
      batch.status === "running" && batch.lastProgressAt < activeRunCutoff(now),
    errorMessage: batch.errorMessage,
  };
}

/**
 * 起動する前の確認の画面の文。件数・費用の目安・上限を出す。
 * 選んでいなければ null（確認をはさまず、サーバーの「選んでください」を出す）。
 */
export function batchStartConfirmation(input: {
  sessionName: string;
  count: number;
  costPerBillMicroUsd: number;
  costLimitMicroUsd: number;
  sourceCount: number;
}): {
  title: string;
  body: string[];
  confirmLabel: string;
} | null {
  if (input.count === 0) {
    return null;
  }
  return {
    title: `${input.sessionName}の${input.count}件の議案の下書きを、AI に作らせますか`,
    body: [
      `費用の目安は ${formatMicroUsd(input.count * input.costPerBillMicroUsd)} です（1件 ${formatMicroUsd(input.costPerBillMicroUsd)} × ${input.count}件）。合計が ${formatMicroUsd(input.costLimitMicroUsd)} に達したら、残りは作らずに止めます。`,
      `貼った資料${input.sourceCount}件を、議案ごとに AI に渡します。1件ずつ順に作るので、終わるまで1件あたり数分かかります。`,
      "できた下書きは、議案ごとの候補になるだけです。解説の書きかけの版と公開ページは変わりません。1件ずつ確かめて取り込み、公開してください。",
    ],
    confirmLabel: "作らせる",
  };
}
