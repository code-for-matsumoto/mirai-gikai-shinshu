import { defineHandler } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { handleInterviewSummary } from "#src/features/bill-interviews/server/services/interview-endpoint.ts";
import {
  createInterviewAiIfAvailable,
  toInterviewRequest,
  waitUntilFor,
} from "#src/features/bill-interviews/server/services/interview-route-deps.ts";

/**
 * AI インタビューの要約（#88）。答え終えたあとに、公開ページのインタビューの画面が送る。
 * 要約は返すだけで、保存しない（保存は「送る」の /api/interview/submit）。
 */
export const POST = defineHandler(async (c) =>
  handleInterviewSummary(db, toInterviewRequest(c), {
    ai: createInterviewAiIfAvailable(env),
    now: () => new Date(),
    waitUntil: waitUntilFor(c),
  })
);
