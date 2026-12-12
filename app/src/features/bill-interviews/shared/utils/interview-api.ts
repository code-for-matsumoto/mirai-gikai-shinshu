import type { InterviewLimitReason } from "./decide-interview-intake.ts";

/*
 * AI インタビューの API（/api/interview/next・summary・submit）が返すもの。どれも JSON。
 * 断ったときは、決まった状態のコードと、理由（reason）だけを返す（本文やエラーの文言は返さない）。
 */

/** 次の質問の応答。kind が finished なら、要約に進む。 */
export type InterviewNextResponse =
  | { ok: true; kind: "question"; question: string }
  | { ok: true; kind: "finished" };

export type InterviewSummaryResponse = { ok: true; summary: string };

export type InterviewSubmitResponse = { ok: true };

/**
 * 断った理由。
 * - forbidden: ほかのサイトから送られた
 * - unsupported: 送り方（Content-Type）が違う・大きすぎる
 * - invalid: 本文の形が違う
 * - consent_outdated: 同意した文面の版が古い（ページを読み込み直してもらう）
 * - page_not_found: 公開している議案（公開している解説があるもの）でない
 * - not_accepting: このインタビューは閉じている・サイト全体で受け付けを止めている
 * - unavailable: LLM のキーがない
 * - ai_failed: AI の呼び出しに失敗した・使えない答えが返った（もう一度押せばよい）
 * - error: そのほかの失敗
 */
export type InterviewFailureReason =
  | "forbidden"
  | "unsupported"
  | "invalid"
  | "consent_outdated"
  | "page_not_found"
  | "not_accepting"
  | "unavailable"
  | "ai_failed"
  | "error"
  | InterviewLimitReason;

export type InterviewErrorResponse = {
  ok: false;
  reason: InterviewFailureReason;
};

const FAILURE_REASONS: readonly InterviewFailureReason[] = [
  "forbidden",
  "unsupported",
  "invalid",
  "consent_outdated",
  "page_not_found",
  "not_accepting",
  "unavailable",
  "ai_failed",
  "error",
  "session_hourly",
  "session_daily",
  "site_busy",
  "site_daily",
];

/** 断ったときの応答の JSON から、理由を読む。読めなければ error。 */
export function readInterviewFailureReason(
  json: unknown
): InterviewFailureReason {
  if (typeof json === "object" && json !== null && "reason" in json) {
    const reason = (json as { reason: unknown }).reason;
    if (FAILURE_REASONS.includes(reason as InterviewFailureReason)) {
      return reason as InterviewFailureReason;
    }
  }
  return "error";
}

/** 次の質問の応答を読む。形が違えば null。 */
export function readInterviewNextResponse(
  json: unknown
): InterviewNextResponse | null {
  if (typeof json !== "object" || json === null) {
    return null;
  }
  const value = json as Record<string, unknown>;
  if (value.ok !== true) {
    return null;
  }
  if (value.kind === "finished") {
    return { ok: true, kind: "finished" };
  }
  if (
    value.kind === "question" &&
    typeof value.question === "string" &&
    value.question.trim() !== ""
  ) {
    return { ok: true, kind: "question", question: value.question };
  }
  return null;
}

/** 要約の応答を読む。形が違えば null。 */
export function readInterviewSummaryResponse(
  json: unknown
): InterviewSummaryResponse | null {
  if (typeof json !== "object" || json === null) {
    return null;
  }
  const value = json as Record<string, unknown>;
  return value.ok === true &&
    typeof value.summary === "string" &&
    value.summary.trim() !== ""
    ? { ok: true, summary: value.summary }
    : null;
}
