import type {
  InterviewAiCheckStatus,
  InterviewAiFlag,
  InterviewReviewStatus,
  InterviewStance,
  InterviewStatus,
} from "../types/interview-values.ts";
import type { InterviewFailureReason } from "./interview-api.ts";

/** 参加者が選べる立場の表示名（公開ページの選択肢と、管理画面）。 */
export const INTERVIEW_STANCE_LABELS: Record<InterviewStance, string> = {
  directly_affected: "この議案で、自分の暮らしや仕事が変わりそう",
  professional: "仕事や活動で、この分野にかかわっている",
  resident: "長野県に住む・通う一人として関心がある",
  other: "その他",
};

/** 立場を選ばなかったときの表示。 */
export const INTERVIEW_NO_STANCE_LABEL = "選ばなかった";

export const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  closed: "閉じている",
  open: "受け付け中",
};

export const INTERVIEW_REVIEW_STATUS_LABELS: Record<
  InterviewReviewStatus,
  string
> = {
  pending: "確認待ち",
  included: "レポートに含める",
  excluded: "レポートに含めない",
};

export const INTERVIEW_AI_CHECK_STATUS_LABELS: Record<
  InterviewAiCheckStatus,
  string
> = {
  pending: "AI の確認はまだ",
  done: "AI の確認済み",
  failed: "AI の確認に失敗",
};

export const INTERVIEW_AI_FLAG_LABELS: Record<InterviewAiFlag, string> = {
  personal_info: "個人の情報の疑い",
  abuse: "誹謗中傷の疑い",
  off_topic: "議案と関係のない内容の疑い",
};

/** 公開ページに出す、断られたときの知らせ（決まった文。送られた値を含めない）。 */
export function describeInterviewFailure(
  reason: InterviewFailureReason | "network"
): string {
  switch (reason) {
    case "not_accepting":
      return "このインタビューは、いまは受け付けていません。ここまでの答えは送っていません（保存していません）。";
    case "consent_outdated":
      return "始める前に示した内容が新しくなりました。ページを読み込み直して、もう一度始めてください。ここまでの答えは送っていません。";
    case "page_not_found":
      return "この議案のインタビューは見つかりませんでした。ページを読み込み直してください。";
    case "unavailable":
      return "いまは AI を使えないため、インタビューを受け付けていません。ここまでの答えは送っていません。";
    case "ai_failed":
      return "AI が次の文を作れませんでした。少し待ってから、もう一度押してください。";
    case "session_hourly":
      return "短い時間に何度も使われたため、いまは受け付けていません。1時間ほど待ってから、もう一度押してください。";
    case "session_daily":
      return "今日使える回数の上限に達しました。明日、もう一度試してください。";
    case "site_busy":
      return "いま、たくさんの人が使っています。1分ほど待ってから、もう一度押してください。";
    case "site_daily":
      return "このサイトで今日受け付けられる上限に達しました。明日、もう一度試してください。";
    case "invalid":
    case "unsupported":
    case "forbidden":
      return "送れませんでした。ページを読み込み直してから、もう一度試してください。";
    case "network":
      return "通信できませんでした。通信の状態を確かめて、もう一度押してください。";
    default:
      return "うまくいきませんでした。少し待ってから、もう一度押してください。";
  }
}
