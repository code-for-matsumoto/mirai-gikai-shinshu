import type { Context } from "hono";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import {
  type AiEnv,
  readAiGatewayConfig,
} from "#src/features/ai/server/ai-gateway-settings.ts";
import { INTERVIEW_MODEL } from "../../shared/types/interview-values.ts";
import { createInterviewAi, type InterviewAi } from "../interview-ai.ts";
import type { InterviewRequest } from "./interview-endpoint.ts";

/*
 * routes/api/interview/*.ts と管理画面で同じに使うもの。routes/ を薄くするため、ここにまとめる。
 * env は routes/・pages/ で void/env から読んで渡す（src/ の中で Worker の env を読まない）。
 */

/** LLM のキーがそろっていれば、インタビューの LLM の呼び出しを作る。なければ null。 */
export function createInterviewAiIfAvailable(env: AiEnv): InterviewAi | null {
  return checkAiAvailability(env, INTERVIEW_MODEL).available
    ? createInterviewAi(readAiGatewayConfig(env))
    : null;
}

/** Hono のリクエストから、API の中身に渡すものを作る。 */
export function toInterviewRequest(c: Context): InterviewRequest {
  return {
    url: c.req.url,
    origin: c.req.header("origin"),
    contentType: c.req.header("content-type"),
    contentLength: c.req.header("content-length"),
    cookie: c.req.header("cookie"),
    readText: () => c.req.text(),
    signal: c.req.raw.signal,
  };
}

/** 応答を返したあとも続ける処理を、Worker に知らせる。 */
export function waitUntilFor(c: Context) {
  return (promise: Promise<unknown>) => {
    try {
      c.executionCtx.waitUntil(promise);
    } catch {
      // waitUntil のない環境（手元の一部）。処理はそのまま続く。
    }
  };
}
