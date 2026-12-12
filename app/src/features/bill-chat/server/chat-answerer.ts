import { APICallError, RetryError, streamText } from "ai";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createAnthropicProvider,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { CHAT_MODEL } from "../shared/types/chat-values.ts";
import type { ChatPrompt } from "../shared/utils/build-chat-prompt.ts";
import {
  CHAT_MAX_OUTPUT_TOKENS,
  CHAT_WEB_SEARCH_MAX_USES,
} from "../shared/utils/chat-settings.ts";

/** ウェブ検索のツールの名前（モデルに見える名前。Anthropic が決めた名前のまま）。 */
export const CHAT_WEB_SEARCH_TOOL_NAME = "web_search";

/**
 * 答えの頭を、流さずにためておく長さ（文字）。Claude は、検索の前に、何をするかを
 * 1〜2文で書くことがある（推論を止めているため、英語で書くこともあった）。
 * この長さまでに検索が始まれば、ためた文を捨てる。
 */
export const CHAT_PREAMBLE_HOLD_CHARS = 200;

/**
 * 答えの流れの1つの出来事。本文は text だけに入る。
 * searching は、ウェブを検索し始めたこと（検索の語は入れない）。
 * links は、検索の結果にあったページの URL（画面は、この URL のサイトへのリンクだけを
 * リンクにする）。
 * finish の webSearches は、使った検索の回数（費用の目安に足す）。
 * error の kind は、こちらで作るエラーの種類（プロバイダの文言や本文を入れない）。
 */
export type ChatAnswerEvent =
  | { type: "text"; text: string }
  | { type: "searching" }
  | { type: "links"; urls: string[] }
  | {
      type: "finish";
      truncated: boolean;
      usage: AiUsage | null;
      webSearches: number;
    }
  | { type: "error"; kind: string }
  | { type: "aborted" };

/**
 * 答えを作る関数。テストでは、LLM を呼ばないものに差し替える。
 * signal が中止されたら、LLM の呼び出しを止め、aborted で終える。
 */
export type ChatAnswerer = {
  modelId: AiModelId;
  answer: (
    prompt: ChatPrompt,
    signal: AbortSignal
  ) => AsyncIterable<ChatAnswerEvent>;
};

/** 1回の答えで、画面に送る検索の結果の URL の数の上限。 */
const MAX_CHAT_LINK_URLS = 30;

/** 送ってよい URL か（http・https だけ。長すぎるものは送らない）。 */
function isWebUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** ウェブ検索のツールの結果（ページの一覧）から、URL を取り出す。 */
export function searchResultUrls(output: unknown): string[] {
  if (!Array.isArray(output)) {
    return [];
  }
  return output.flatMap((item) =>
    typeof item === "object" && item !== null && "url" in item
      ? [(item as { url: unknown }).url].filter(isWebUrl)
      : []
  );
}

/** まだ送っていない URL だけを返し、送ったものとして覚える（上限まで）。 */
function newWebUrls(urls: readonly unknown[], seen: Set<string>): string[] {
  const fresh: string[] = [];
  for (const url of urls) {
    if (!isWebUrl(url) || seen.has(url) || seen.size >= MAX_CHAT_LINK_URLS) {
      continue;
    }
    seen.add(url);
    fresh.push(url);
  }
  return fresh;
}

/** エラーから、記録に残してよい種類を作る（名前と HTTP の状態だけ）。 */
export function describeChatError(error: unknown): string {
  // やり直したあとの失敗は、最後の失敗の種類にする。
  if (RetryError.isInstance(error)) {
    return describeChatError(error.lastError);
  }
  if (APICallError.isInstance(error)) {
    return error.statusCode === undefined
      ? error.name
      : `${error.name}（HTTP ${error.statusCode}）`;
  }
  return error instanceof Error ? error.name : typeof error;
}

/**
 * AI Gateway を通して、Claude に答えをストリーミングで作らせる。
 * - Anthropic のウェブ検索（サーバー側で動くツール）を、1回の答えで
 *   CHAT_WEB_SEARCH_MAX_USES 回まで使わせる（2026-12-12 に運営者が決めた）。
 *   検索と結果の読み込みは Anthropic の中で済むので、こちらでツールを動かす手順はない
 * - 推論（thinking）は使わない（reasoning: "none"。短い答えなので、速さと費用を優先する）
 * - やり直しは SDK の中で1回まで（読む人が待っているので、長く待たせない）
 * - onError を必ず渡す。既定の onError はエラーをそのまま console.error に出し、
 *   エラーにはリクエストの本文（質問と材料）が入っていることがあるため
 */
export function createChatAnswerer(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): ChatAnswerer {
  const modelId = CHAT_MODEL;
  return {
    modelId,
    answer: async function* (prompt, signal) {
      let failed: string | null = null;
      let webSearches = 0;
      try {
        const anthropic = createAnthropicProvider(config, options);
        const result = streamText({
          model: anthropic(modelId),
          tools: {
            [CHAT_WEB_SEARCH_TOOL_NAME]: anthropic.tools.webSearch_20250305({
              maxUses: CHAT_WEB_SEARCH_MAX_USES,
              userLocation: {
                type: "approximate",
                country: "JP",
                region: "Nagano",
                timezone: "Asia/Tokyo",
              },
            }),
          },
          instructions: prompt.instructions,
          messages: prompt.messages,
          // 推論を止める。指定しないと、モデルが推論に出力の上限の大半を使い、
          // 答えが途中で切れることがある（評価で、800トークンのうち709を推論に使った）。
          reasoning: "none",
          maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
          maxRetries: 1,
          abortSignal: signal,
          onError: () => {
            // 出来事の流れ（error）で受け取る。ここでは何も出さない。
          },
        });
        // 検索の前置き（「調べます」など）を出さないため、文の頭を少しためておく。
        // 検索が始まったら、ためていた文は捨てる。たまった文が長くなったら答えとみなし、
        // そこからは届いたまま流す。
        let pending = "";
        let live = false;
        const notified = new Set<string>();
        const seenUrls = new Set<string>();
        for await (const part of result.stream) {
          switch (part.type) {
            case "source": {
              const urls = newWebUrls(
                part.sourceType === "url" ? [part.url] : [],
                seenUrls
              );
              if (urls.length > 0) {
                yield { type: "links", urls };
              }
              break;
            }
            case "tool-result": {
              if (part.toolName !== CHAT_WEB_SEARCH_TOOL_NAME) {
                break;
              }
              const urls = newWebUrls(searchResultUrls(part.output), seenUrls);
              if (urls.length > 0) {
                yield { type: "links", urls };
              }
              break;
            }
            case "text-delta":
              if (part.text === "") {
                break;
              }
              if (live) {
                yield { type: "text", text: part.text };
                break;
              }
              pending += part.text;
              if (pending.length > CHAT_PREAMBLE_HOLD_CHARS) {
                yield { type: "text", text: pending };
                pending = "";
                live = true;
              }
              break;
            case "tool-input-start":
              if (part.toolName === CHAT_WEB_SEARCH_TOOL_NAME) {
                pending = "";
                live = false;
                if (!notified.has(part.id)) {
                  notified.add(part.id);
                  yield { type: "searching" };
                }
              }
              break;
            case "tool-call":
              if (part.toolName === CHAT_WEB_SEARCH_TOOL_NAME) {
                webSearches += 1;
                pending = "";
                live = false;
                if (!notified.has(part.toolCallId)) {
                  notified.add(part.toolCallId);
                  yield { type: "searching" };
                }
              }
              break;
            case "error":
              failed ??= describeChatError(part.error);
              break;
            case "abort":
              yield { type: "aborted" };
              return;
            case "finish":
              if (failed !== null || part.finishReason === "error") {
                yield { type: "error", kind: failed ?? "finish_error" };
                return;
              }
              if (pending !== "") {
                yield { type: "text", text: pending };
              }
              yield {
                type: "finish",
                truncated: part.finishReason === "length",
                usage: toAiUsage(part.totalUsage),
                webSearches,
              };
              return;
          }
        }
        if (signal.aborted) {
          yield { type: "aborted" };
          return;
        }
        yield { type: "error", kind: failed ?? "no_finish" };
      } catch (error) {
        if (signal.aborted) {
          yield { type: "aborted" };
          return;
        }
        yield { type: "error", kind: describeChatError(error) };
      }
    },
  };
}
