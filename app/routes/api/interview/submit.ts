import { defineHandler } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { handleInterviewSubmit } from "#src/features/bill-interviews/server/services/interview-endpoint.ts";
import {
  createInterviewAiIfAvailable,
  toInterviewRequest,
  waitUntilFor,
} from "#src/features/bill-interviews/server/services/interview-route-deps.ts";

/**
 * AI インタビューの「送る」（#88）。ここで初めて、対話と要約を保存する。
 * 保存したあとの AI の確認（個人の情報などの印）は、c.executionCtx.waitUntil で
 * 応答を返したあとに行う。
 */
export const POST = defineHandler(async (c) =>
  handleInterviewSubmit(db, toInterviewRequest(c), {
    ai: createInterviewAiIfAvailable(env),
    now: () => new Date(),
    waitUntil: waitUntilFor(c),
  })
);
