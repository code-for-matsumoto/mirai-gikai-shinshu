import type { ChatLimitReason } from "./decide-chat-intake.ts";

/*
 * AI チャットの API（POST /api/chat）が返すもの。
 *
 * 受け付けたときは、200 で、1行に1つの JSON（NDJSON）を流す。
 *   {"type":"sources","sources":[…]}   最初に1回。答えが番号で示す出典の一覧
 *   {"type":"searching"}               ウェブを検索し始めた（検索の語は送らない）
 *   {"type":"links","urls":[…]}        検索の結果にあったページの URL（リンクにしてよいサイト）
 *   {"type":"text","text":"…"}         答えの続き（届いたものから）
 *   {"type":"done","truncated":false}   最後まで返した（truncated は、長さの上限で切れたか）
 *   {"type":"error"}                    途中で失敗した（理由の文は送らない）
 * 受け付けなかったときは、JSON（ChatErrorResponse）と、決まった状態のコードを返す。
 *
 * サーバーは届いたものを1つずつ JSON にして流すだけにする（全文をためて加工しない）。
 * Workers の CPU の時間を短くするため。
 */

/** 答えが番号で示す出典の1つ。リンクはサーバーが持つ URL だけを使う。 */
export type ChatSourceLink = {
  /** 答えの中の [出典N] の N。 */
  number: number;
  /** 画面に出す名前。 */
  label: string;
  /** 行き先。サイトの外の資料の URL か、サイトの中のパス（用語集など）。 */
  href: string;
};

export type ChatStreamEvent =
  | { type: "sources"; sources: ChatSourceLink[] }
  | { type: "searching" }
  | { type: "links"; urls: string[] }
  | { type: "text"; text: string }
  | { type: "done"; truncated: boolean }
  | { type: "error" };

export const CHAT_STREAM_CONTENT_TYPE = "application/x-ndjson; charset=utf-8";

/** 断った理由（JSON の応答の reason）。 */
export type ChatFailureReason =
  | "forbidden"
  | "unsupported"
  | "invalid"
  | "page_not_found"
  | "unavailable"
  | "error"
  | ChatLimitReason;

export type ChatErrorResponse = { ok: false; reason: ChatFailureReason };

const CHAT_FAILURE_REASONS: readonly ChatFailureReason[] = [
  "forbidden",
  "unsupported",
  "invalid",
  "page_not_found",
  "unavailable",
  "error",
  "session_hourly",
  "session_daily",
  "site_busy",
  "site_daily",
];

/** 断ったときの応答の JSON から、理由を読む。読めなければ error。 */
export function readChatFailureReason(json: unknown): ChatFailureReason {
  if (typeof json === "object" && json !== null && "reason" in json) {
    const reason = (json as { reason: unknown }).reason;
    if (CHAT_FAILURE_REASONS.includes(reason as ChatFailureReason)) {
      return reason as ChatFailureReason;
    }
  }
  return "error";
}

/** 1つの出来事を、流す1行にする。 */
export function encodeChatStreamEvent(event: ChatStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

function isSourceLink(value: unknown): value is ChatSourceLink {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const source = value as Record<string, unknown>;
  return (
    typeof source.number === "number" &&
    Number.isInteger(source.number) &&
    typeof source.label === "string" &&
    typeof source.href === "string"
  );
}

/** 1行を読む。知らない形の行は null（読み飛ばす）。 */
export function parseChatStreamLine(line: string): ChatStreamEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const event = value as Record<string, unknown>;
  switch (event.type) {
    case "sources":
      return Array.isArray(event.sources) && event.sources.every(isSourceLink)
        ? { type: "sources", sources: event.sources }
        : null;
    case "searching":
      return { type: "searching" };
    case "links":
      return Array.isArray(event.urls) &&
        event.urls.every((url) => typeof url === "string")
        ? { type: "links", urls: event.urls }
        : null;
    case "text":
      return typeof event.text === "string"
        ? { type: "text", text: event.text }
        : null;
    case "done":
      return { type: "done", truncated: event.truncated === true };
    case "error":
      return { type: "error" };
    default:
      return null;
  }
}

/**
 * 届いた文字の塊から、行ごとの出来事を取り出す。行の途中で切れた残りを返す
 * （次の塊の頭につなげる）。
 */
export function splitChatStreamChunk(
  buffered: string,
  chunk: string
): { events: ChatStreamEvent[]; rest: string } {
  const lines = `${buffered}${chunk}`.split("\n");
  const rest = lines.pop() ?? "";
  const events = lines.flatMap((line) => {
    const event = line.trim() === "" ? null : parseChatStreamLine(line);
    return event ? [event] : [];
  });
  return { events, rest };
}
