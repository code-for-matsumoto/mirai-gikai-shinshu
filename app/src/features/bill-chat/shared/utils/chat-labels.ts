import type { ChatRequestOutcome } from "../types/chat-values.ts";
import {
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HOURLY_LIMIT,
} from "./chat-settings.ts";
import type { ChatFailureReason } from "./chat-stream.ts";
import type { ChatLimitReason } from "./decide-chat-intake.ts";

/** 画面に出す、答えられなかったときの知らせ（決まった文。送った文は入れない）。 */
export function describeChatFailure(
  reason: ChatFailureReason | "network" | "stream"
): string {
  switch (reason) {
    case "invalid":
      return "質問を送れませんでした。質問の長さを確かめてください。";
    case "page_not_found":
      return "この議案には、いまは質問できません。";
    case "unavailable":
      return "いまは AI チャットを使えません。";
    case "session_hourly":
      return `質問は1時間に${CHAT_SESSION_HOURLY_LIMIT}回までです。時間をおいて、また質問してください。`;
    case "session_daily":
      return `質問は1日に${CHAT_SESSION_DAILY_LIMIT}回までです。明日また質問してください。`;
    case "site_busy":
      return "いま、質問が集まっています。1分ほどおいて、また質問してください。";
    case "site_daily":
      return "今日の AI チャットは、サイト全体の上限に達しました。明日また質問してください。";
    case "network":
      return "通信が切れました。もう一度送ってください。";
    case "stream":
      return "答えを作るのに失敗しました。もう一度送ってください。";
    case "forbidden":
    case "unsupported":
    case "error":
      return "質問を受け付けられませんでした。時間をおいて、もう一度送ってください。";
  }
}

/** 管理画面に出す、1回の質問の結果の名前。 */
export const CHAT_REQUEST_OUTCOME_LABELS: Record<ChatRequestOutcome, string> = {
  running: "答えの終わりを記録できなかった",
  refused: "上限で断った",
  answered: "答えた",
  truncated: "長さの上限で切れた",
  aborted: "読む人が止めた",
  failed: "失敗した",
};

/** 管理画面に出す、上限で断った理由の名前。知らない値はそのまま出す。 */
export function describeChatLimitReason(reason: string | null): string {
  const labels: Record<ChatLimitReason, string> = {
    session_hourly: "1人の1時間の回数",
    session_daily: "1人の24時間の回数",
    site_busy: "サイト全体の1分の回数",
    site_daily: "サイト全体の1日の回数か費用",
  };
  return reason !== null && reason in labels
    ? labels[reason as ChatLimitReason]
    : (reason ?? "");
}
