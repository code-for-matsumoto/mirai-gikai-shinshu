import { z } from "zod";
import { checkReportRequest } from "#src/features/error-reports/shared/utils/error-report-request.ts";
import type { Database } from "#src/lib/database.ts";
import { MAX_INTERVIEW_GOAL_LENGTH } from "../../shared/utils/interview-settings.ts";
import type { InterviewAi } from "../interview-ai.ts";
import { findInterviewForAdmin } from "../repositories/interview-repository.ts";
import { suggestInterviewPillars } from "./interview-ai-calls.ts";
import type { InterviewRequest } from "./interview-endpoint.ts";

/** 柱の案の API が返すもの。 */
export type PillarSuggestionResponse =
  | { ok: true; pillars: string[] }
  | {
      ok: false;
      reason:
        | "forbidden"
        | "unsupported"
        | "invalid"
        | "not_found"
        | "unavailable"
        | "ai_failed"
        | "error";
    };

/** フォームにいま書いてある「聞きたいこと」を送る（保存する前のものでよい）。 */
const bodySchema = z.object({
  goal: z.string().max(MAX_INTERVIEW_GOAL_LENGTH),
});

/** 送る本文の大きさの上限（聞きたいことだけなので小さい）。 */
const MAX_PILLAR_REQUEST_BYTES = 16 * 1024;

function respond(status: number, body: PillarSuggestionResponse): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * 管理画面の「AI に柱の案を作らせる」（POST /api/admin/interviews/[id]/pillar-suggestions）。
 * 管理者であることは、呼ぶ側（routes/）が requireAdmin で確かめる。
 * 案は返すだけで保存しない。画面のフォームに入れ、管理者が直して「保存する」を押したときに
 * 初めて保存される。
 */
export async function handlePillarSuggestionRequest(
  db: Database,
  request: InterviewRequest,
  deps: {
    interviewId: number;
    ai: InterviewAi | null;
    now: () => Date;
    logError?: (message: string, errorName: string) => void;
  }
): Promise<Response> {
  const check = checkReportRequest(request, MAX_PILLAR_REQUEST_BYTES);
  if (!check.ok) {
    return respond(check.status, { ok: false, reason: check.reason });
  }
  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(JSON.parse(await request.readText()));
    if (!parsed.success) {
      return respond(400, { ok: false, reason: "invalid" });
    }
    body = parsed.data;
  } catch {
    return respond(400, { ok: false, reason: "invalid" });
  }
  if (deps.ai === null) {
    return respond(503, { ok: false, reason: "unavailable" });
  }
  try {
    const found = await findInterviewForAdmin(db, deps.interviewId);
    if (!found) {
      return respond(404, { ok: false, reason: "not_found" });
    }
    const result = await suggestInterviewPillars(
      db,
      deps.ai,
      {
        interviewId: found.interview.id,
        billId: found.bill.id,
        goal: body.goal,
      },
      { now: deps.now }
    );
    if (!result.ok) {
      return respond(result.reason === "not_found" ? 404 : 502, {
        ok: false,
        reason: result.reason,
      });
    }
    return respond(200, { ok: true, pillars: result.pillars });
  } catch (error) {
    (deps.logError ?? console.error)(
      "AI インタビューの柱の案を作れなかった",
      error instanceof Error ? error.name : typeof error
    );
    return respond(500, { ok: false, reason: "error" });
  }
}
