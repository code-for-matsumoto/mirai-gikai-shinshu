import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  INTERVIEW_REPORT_FEW_RESPONSES,
  INTERVIEW_REPORT_NO_STANCE,
  type InterviewReportStanceKey,
  type InterviewReportStats,
  MAX_INTERVIEW_REPORT_MATERIAL_LENGTH,
  MAX_INTERVIEW_REPORT_RESPONSES,
} from "../types/interview-report-values.ts";
import {
  INTERVIEW_STANCES,
  type InterviewStance,
} from "../types/interview-values.ts";
import type { InterviewTurnInput } from "./interview-input.ts";

/*
 * レポートの材料（管理者が「含める」とした回答）の数え方と、作れるかの判断。
 * DB と LLM には触らない純粋関数。
 */

/** レポートの材料にする回答（本文を含む。公開ページからは読まない）。 */
export type ReportMaterialResponse = {
  id: number;
  transcript: readonly InterviewTurnInput[];
  summary: string;
  stance: InterviewStance | null;
  submittedAt: string;
};

/** 回答1件の、材料としての文字数（要約と、対話の質問と答えの文字の合計）。 */
export function responseMaterialLength(
  response: Pick<ReportMaterialResponse, "transcript" | "summary">
): number {
  return (
    [...response.summary].length +
    response.transcript.reduce((sum, turn) => sum + [...turn.content].length, 0)
  );
}

/** 材料の文字数の合計。 */
export function materialLength(
  responses: readonly Pick<ReportMaterialResponse, "transcript" | "summary">[]
): number {
  return responses.reduce(
    (sum, response) => sum + responseMaterialLength(response),
    0
  );
}

/** 立場ごとの数の、決まった並び（選んだ立場の順のあとに、選ばなかった回答）。 */
export const INTERVIEW_REPORT_STANCE_KEYS: readonly InterviewReportStanceKey[] =
  [...INTERVIEW_STANCES, INTERVIEW_REPORT_NO_STANCE];

/**
 * 材料にした回答の数・期間・立場ごとの数。公開ページに出す数で、DB の回答から数える
 * （AI に数えさせない）。回答がなければ null。
 */
export function computeInterviewReportStats(
  responses: readonly Pick<ReportMaterialResponse, "stance" | "submittedAt">[]
): InterviewReportStats | null {
  if (responses.length === 0) {
    return null;
  }
  const stanceCounts = Object.fromEntries(
    INTERVIEW_REPORT_STANCE_KEYS.map((key) => [key, 0])
  ) as Record<InterviewReportStanceKey, number>;
  let first = responses[0].submittedAt;
  let last = responses[0].submittedAt;
  for (const response of responses) {
    stanceCounts[response.stance ?? INTERVIEW_REPORT_NO_STANCE] += 1;
    if (response.submittedAt < first) {
      first = response.submittedAt;
    }
    if (response.submittedAt > last) {
      last = response.submittedAt;
    }
  }
  return {
    responseCount: responses.length,
    firstSubmittedAt: first,
    lastSubmittedAt: last,
    stanceCounts,
  };
}

export type InterviewReportStartDecision =
  | {
      ok: true;
      /** 含める回答が INTERVIEW_REPORT_FEW_RESPONSES 件より少ない（注意を出す。止めはしない）。 */
      fewResponses: boolean;
    }
  | {
      ok: false;
      reason: "no_responses" | "too_many_responses" | "too_long";
    };

/**
 * レポートを作れるか。含める回答が0件なら作れない。数か文字数が上限を超えるときも作らない
 * （黙って一部だけで作らないため）。10件より少ないときは、作れるが注意を出す
 * （2026-12-11 に運営者が決めた）。
 */
export function decideInterviewReportStart(input: {
  responseCount: number;
  materialLength: number;
}): InterviewReportStartDecision {
  if (input.responseCount === 0) {
    return { ok: false, reason: "no_responses" };
  }
  if (input.responseCount > MAX_INTERVIEW_REPORT_RESPONSES) {
    return { ok: false, reason: "too_many_responses" };
  }
  if (input.materialLength > MAX_INTERVIEW_REPORT_MATERIAL_LENGTH) {
    return { ok: false, reason: "too_long" };
  }
  return {
    ok: true,
    fewResponses: input.responseCount < INTERVIEW_REPORT_FEW_RESPONSES,
  };
}

/** 指示・議案の情報など、回答のほかに渡す分のトークン数の見込み。 */
const PROMPT_OVERHEAD_TOKENS = 4_000;
/** 出力（推論の分を含む）のトークン数の見込み。 */
const EXPECTED_OUTPUT_TOKENS = 6_000;

/**
 * 1回の費用の目安（100万分の1ドル）。日本語は1文字がおよそ1トークンとして、材料の文字数から
 * 見込む。実際の費用は、実行の記録に残る。単価のないモデルは null。
 */
export function estimateInterviewReportCostMicroUsd(
  modelId: AiModelId,
  materialChars: number
): number | null {
  return estimateAiCostMicroUsd(modelId, {
    inputTokens: materialChars + PROMPT_OVERHEAD_TOKENS,
    outputTokens: EXPECTED_OUTPUT_TOKENS,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    reasoningTokens: null,
  });
}
