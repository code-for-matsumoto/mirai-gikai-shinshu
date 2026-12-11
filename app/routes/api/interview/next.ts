import { defineHandler } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { handleInterviewNext } from "#src/features/bill-interviews/server/services/interview-endpoint.ts";
import {
  createInterviewAiIfAvailable,
  toInterviewRequest,
  waitUntilFor,
} from "#src/features/bill-interviews/server/services/interview-route-deps.ts";

/**
 * AI インタビューの次の質問（#88）。公開ページのインタビューの画面が送る。ログインは要らない。
 * 確かめること・返す値は src/features/bill-interviews/server/services/interview-endpoint.ts。
 * 対話の本文は保存しない（「送る」まではブラウザのメモリにだけある）。
 */
export const POST = defineHandler(async (c) =>
  handleInterviewNext(db, toInterviewRequest(c), {
    ai: createInterviewAiIfAvailable(env),
    now: () => new Date(),
    waitUntil: waitUntilFor(c),
  })
);
