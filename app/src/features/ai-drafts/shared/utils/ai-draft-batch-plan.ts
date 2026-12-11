import { compareBillNumbers } from "#src/features/bills/shared/utils/bill-number.ts";
import type { BillNumberSeries } from "#src/features/bills/shared/types/bill-values.ts";
import {
  type AiDraftBatchStopReason,
  type AiDraftMaterialCoverage,
  MAX_AI_DRAFT_BATCH_BILLS,
} from "../types/ai-draft-batch-values.ts";
import type { AiDraftClaim } from "../types/ai-draft-values.ts";

/*
 * 会期の議案の解説の下書きを、AI にまとめて作らせるときの判断（DB と LLM には触らない）。
 */

/** まとめての実行の対象にできる、会期の議案。 */
export type AiDraftBatchCandidate = {
  id: number;
  numberSeries: BillNumberSeries;
  number: number;
  title: string;
  /** 解説（ふつう・くわしくのどちらか）の行がある。 */
  hasExplanation: boolean;
  /** AI の下書き（候補）が1つでもある。 */
  hasAiDraft: boolean;
  /** この議案の下書きを、いま作っている最中。 */
  hasRunningDraft: boolean;
};

/** 既定で選ぶ議案か（解説も AI の下書きの候補もなく、作っている最中でもない）。 */
export function isDefaultBatchTarget(
  candidate: AiDraftBatchCandidate
): boolean {
  return (
    !candidate.hasExplanation &&
    !candidate.hasAiDraft &&
    !candidate.hasRunningDraft
  );
}

/** 議案を番号の順に並べる（県議会のページと同じ順）。 */
export function sortBatchCandidates<T extends AiDraftBatchCandidate>(
  candidates: T[]
): T[] {
  return [...candidates].sort((a, b) =>
    compareBillNumbers(
      { series: a.numberSeries, number: a.number },
      { series: b.numberSeries, number: b.number }
    )
  );
}

/**
 * 既定で選ぶ議案の ID（番号の順に、上限まで）と、上限を超えて選べなかった数。
 * 上限を超えた分は、次のまとめての実行で、また既定で選ばれる。
 */
export function defaultBatchBillIds(
  candidates: AiDraftBatchCandidate[],
  limit: number = MAX_AI_DRAFT_BATCH_BILLS
): { ids: number[]; overflow: number } {
  const targets = sortBatchCandidates(candidates).filter(isDefaultBatchTarget);
  return {
    ids: targets.slice(0, limit).map((candidate) => candidate.id),
    overflow: Math.max(0, targets.length - limit),
  };
}

export type BatchTargetResolution =
  | { ok: true; billIds: number[] }
  | { ok: false; reason: "not_in_session" | "too_many" | "empty" };

/**
 * 選んだ議案を、会期の議案と突き合わせて、作る順（番号の順）に並べる。
 * 会期にない議案が入っていたら断る（画面を開いたあとに議案が消えた・別の会期のもの）。
 * 作っている最中の議案は、断らずに残す（Workflow が、その時点で確かめて飛ばす）。
 */
export function resolveBatchTargets(
  candidates: AiDraftBatchCandidate[],
  selectedIds: number[],
  limit: number = MAX_AI_DRAFT_BATCH_BILLS
): BatchTargetResolution {
  const selected = new Set(selectedIds);
  if (selected.size === 0) {
    return { ok: false, reason: "empty" };
  }
  if (selected.size > limit) {
    return { ok: false, reason: "too_many" };
  }
  const inSession = new Set(candidates.map((candidate) => candidate.id));
  if ([...selected].some((id) => !inSession.has(id))) {
    return { ok: false, reason: "not_in_session" };
  }
  return {
    ok: true,
    billIds: sortBatchCandidates(candidates)
      .filter((candidate) => selected.has(candidate.id))
      .map((candidate) => candidate.id),
  };
}

/**
 * 1件あたりの費用の目安（100万分の1ドル）。最近の実行の費用の平均（小数は切り上げ）。
 * 記録がなければ、決めておいた目安（fallback）を使う。
 */
export function estimateCostPerBill(
  recentCosts: number[],
  fallbackMicroUsd: number
): { microUsd: number; basis: "recent" | "fallback"; samples: number } {
  if (recentCosts.length === 0) {
    return { microUsd: fallbackMicroUsd, basis: "fallback", samples: 0 };
  }
  const total = recentCosts.reduce((sum, cost) => sum + cost, 0);
  return {
    microUsd: Math.ceil(total / recentCosts.length),
    basis: "recent",
    samples: recentCosts.length,
  };
}

/**
 * 次の議案を作る前に、まとめての実行を続けるか。止めるなら、その理由。
 * 管理者が「止める」を押していれば止める。費用の目安の合計が上限に達していれば止める
 * （1件の途中では止めないので、上限を1件分ほど超えることがある）。
 */
export function decideBatchContinuation(input: {
  stopRequested: boolean;
  spentMicroUsd: number;
  limitMicroUsd: number;
}): AiDraftBatchStopReason | null {
  if (input.stopRequested) {
    return "requested";
  }
  if (input.spentMicroUsd >= input.limitMicroUsd) {
    return "cost_limit";
  }
  return null;
}

/**
 * できた下書き（ふつう・くわしく）が、貼った資料（出典1から）に結びつくか。
 * 資料を示した記述のうち、1つでも抜き出しが資料の中に見つかれば found。
 * 資料を示した記述はあるが、どれも抜き出しが見つからなければ cited_not_found。
 * 資料を示した記述がなければ none（議案の情報（出典0）だけで書いた）。
 * 出典0と資料の両方を示した記述は、抜き出しがどちらにあったか分からないので、found に数えない。
 */
export function judgeMaterialCoverage(
  drafts: { claims: AiDraftClaim[] }[]
): AiDraftMaterialCoverage {
  const cited = drafts
    .flatMap((draft) => draft.claims)
    .filter((claim) => claim.sourceNumbers.some((number) => number >= 1));
  if (cited.length === 0) {
    return "none";
  }
  const found = cited.some(
    (claim) =>
      claim.excerptFound && claim.sourceNumbers.every((number) => number >= 1)
  );
  return found ? "found" : "cited_not_found";
}
