import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import type { AiDraftRunStatus } from "../types/ai-draft-values.ts";

/** 実行の状態の表示名。 */
export const AI_DRAFT_RUN_STATUS_LABELS: Record<AiDraftRunStatus, string> = {
  running: "作成中",
  succeeded: "完了",
  failed: "失敗",
};

/** トークン数。記録がなければ「—」。 */
export function formatTokenCount(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("ja-JP");
}

/** かかった時間（ミリ秒）を「1分23秒」「45秒」にする。記録がなければ「—」。 */
export function formatDuration(ms: number | null): string {
  if (ms === null || ms < 0) {
    return "—";
  }
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) {
    return `${seconds}秒`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}分` : `${minutes}分${rest}秒`;
}

/** 実行の記録を、画面に出す形にする。本文は記録にないので、出すのは数と固定の文だけ。 */
export type AiDraftRunView = {
  id: number;
  status: AiDraftRunStatus;
  statusLabel: string;
  startedAt: string;
  actorName: string;
  modelId: string;
  sourceCount: number;
  sourceTextLength: number;
  inputTokens: string;
  outputTokens: string;
  cacheReadTokens: string;
  reasoningTokens: string;
  cost: string;
  duration: string;
  errorMessage: string | null;
};

export function toAiDraftRunView(run: {
  id: number;
  status: AiDraftRunStatus;
  startedAt: string;
  actorName: string;
  modelId: string;
  sources: unknown[];
  sourceTextLength: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  reasoningTokens: number | null;
  estimatedCostMicroUsd: number | null;
  durationMs: number | null;
  errorMessage: string | null;
}): AiDraftRunView {
  return {
    id: run.id,
    status: run.status,
    statusLabel: AI_DRAFT_RUN_STATUS_LABELS[run.status],
    startedAt: run.startedAt,
    actorName: run.actorName,
    modelId: run.modelId,
    sourceCount: run.sources.length,
    sourceTextLength: run.sourceTextLength,
    inputTokens: formatTokenCount(run.inputTokens),
    outputTokens: formatTokenCount(run.outputTokens),
    cacheReadTokens: formatTokenCount(run.cacheReadTokens),
    reasoningTokens: formatTokenCount(run.reasoningTokens),
    // 実行中は、まだ使った量がない。終わって単価がないモデルは「不明」。
    cost:
      run.status === "running"
        ? "—"
        : run.inputTokens === null && run.outputTokens === null
          ? "—"
          : formatMicroUsd(run.estimatedCostMicroUsd),
    duration: formatDuration(run.durationMs),
    errorMessage: run.errorMessage,
  };
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * 日本時間の、その月の初め（1日の0時）を、DB の時刻の形（UTC の `2026-11-30T15:00:00Z`）で返す。
 * 「今月使った量」を数えるため。実行環境のタイムゾーンに依存しない。
 */
export function startOfJapanMonthUtc(now: Date): {
  startedFrom: string;
  label: string;
} {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1) - JST_OFFSET_MS);
  return {
    startedFrom: start.toISOString().replace(/\.\d{3}Z$/, "Z"),
    label: `${year}年${month + 1}月`,
  };
}
