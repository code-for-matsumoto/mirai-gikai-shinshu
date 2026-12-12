import { HTTPException } from "hono/http-exception";
import { defineHandler } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  createInterviewAiIfAvailable,
  toInterviewRequest,
} from "#src/features/bill-interviews/server/services/interview-route-deps.ts";
import { handlePillarSuggestionRequest } from "#src/features/bill-interviews/server/services/pillar-suggestion-endpoint.ts";

/**
 * 管理画面の「AI に柱の案を作らせる」（#88）。案を JSON で返すだけで、保存しない。
 * 確かめること・返す値は src/features/bill-interviews/server/services/pillar-suggestion-endpoint.ts。
 * 質問・要約のモデルと柱の案のモデルは、どちらも Anthropic なので、キーの確かめは同じ。
 */
export const POST = defineHandler(async (c) => {
  requireAdmin(c, { whenSignedOut: "401" });
  const interviewId = Number(c.req.param("id"));
  if (!Number.isInteger(interviewId) || interviewId <= 0) {
    throw new HTTPException(404);
  }
  return handlePillarSuggestionRequest(db, toInterviewRequest(c), {
    interviewId,
    ai: createInterviewAiIfAvailable(env),
    now: () => new Date(),
  });
});
