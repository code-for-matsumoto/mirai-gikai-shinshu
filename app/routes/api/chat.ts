import { defineHandler } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { readAiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { createChatAnswerer } from "#src/features/bill-chat/server/chat-answerer.ts";
import { handleChatRequest } from "#src/features/bill-chat/server/services/chat-endpoint.ts";
import { CHAT_MODEL } from "#src/features/bill-chat/shared/types/chat-values.ts";

/**
 * AI チャットを出せるか（LLM のキーがあるか）。公開ページの入力欄（SiteChat）が、
 * ページを読み込んだときに1回だけ聞く。足りない変数の名前などは返さない。
 * 読む人によって変わらない値なので、ブラウザに5分持たせる。
 */
export const GET = defineHandler((c) => {
  c.header("Cache-Control", "public, max-age=300");
  return c.json({
    available: checkAiAvailability(env, CHAT_MODEL).available,
  });
});

/**
 * AI チャット（#36）。公開ページの画面の下の入力欄（SiteChat）が送る。ログインは要らない。
 * 確かめること・返す値は src/features/bill-chat/server/services/chat-endpoint.ts。
 *
 * - 回数を数えるための匿名のセッションの Cookie は、この応答でだけ発行する
 * - 質問と答えの本文は DB（chat_requests）にだけ残し、ログにもエラーの応答にも出さない
 * - 答えを流し終えたあとの記録（答えの本文・使った量）は、c.executionCtx.waitUntil で
 *   応答を返したあとも続ける（Void は Cloudflare の ExecutionContext を Hono に渡している）
 * - LLM のキーがなければ 503（公開ページにも入力欄を出さない。上の GET で確かめる）
 */
export const POST = defineHandler(async (c) => {
  const answerer = checkAiAvailability(env, CHAT_MODEL).available
    ? createChatAnswerer(readAiGatewayConfig(env))
    : null;
  return handleChatRequest(
    db,
    {
      url: c.req.url,
      origin: c.req.header("origin"),
      contentType: c.req.header("content-type"),
      contentLength: c.req.header("content-length"),
      cookie: c.req.header("cookie"),
      readText: () => c.req.text(),
      signal: c.req.raw.signal,
    },
    {
      answerer,
      now: () => new Date(),
      waitUntil: (promise) => {
        try {
          c.executionCtx.waitUntil(promise);
        } catch {
          // waitUntil のない環境（手元の一部）。処理はそのまま続く。
        }
      },
    }
  );
});
