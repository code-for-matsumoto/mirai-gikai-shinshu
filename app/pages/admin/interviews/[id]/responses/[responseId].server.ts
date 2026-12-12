import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findInterviewForAdmin } from "#src/features/bill-interviews/server/repositories/interview-repository.ts";
import {
  deleteInterviewResponse,
  findInterviewResponseForAdmin,
  reviewInterviewResponse,
} from "#src/features/bill-interviews/server/repositories/interview-response-repository.ts";
import { retryInterviewModeration } from "#src/features/bill-interviews/server/services/interview-ai-calls.ts";
import { createInterviewAiIfAvailable } from "#src/features/bill-interviews/server/services/interview-route-deps.ts";
import { interviewResponseAuditEntry } from "#src/features/bill-interviews/shared/utils/interview-audit-entries.ts";
import { interviewReviewFormSchema } from "#src/features/bill-interviews/shared/utils/interview-forms.ts";
import { canRetryInterviewAiCheck } from "#src/features/bill-interviews/shared/utils/interview-ai-check.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

/** URL のインタビューと回答を読む。回答が別のインタビューのものなら null。 */
async function findTarget(c: Context) {
  const { id, responseId } =
    c.req.param() as PageParams<"/admin/interviews/[id]/responses/[responseId]">;
  const ids = z
    .object({
      id: z.coerce.number().int().positive(),
      responseId: z.coerce.number().int().positive(),
    })
    .safeParse({ id, responseId });
  if (!ids.success) {
    return null;
  }
  const [found, response] = await Promise.all([
    findInterviewForAdmin(db, ids.data.id),
    findInterviewResponseForAdmin(db, ids.data.responseId),
  ]);
  if (!found || !response || response.interviewId !== found.interview.id) {
    return null;
  }
  return { found, response };
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const target = await findTarget(c);
  if (!target) {
    return c.notFound();
  }
  const { found, response } = target;
  const now = new Date();
  const shell = await loadAdminShell(db, admin, c.req.query());
  return {
    shell,
    interview: { id: found.interview.id },
    bill: {
      label: `${formatAssemblySessionName(found.session)} ${formatBillAuditLabel(found.bill)}`,
    },
    response: {
      id: response.id,
      transcript: response.transcript,
      summary: response.summary,
      stance: response.stance,
      consentVersion: response.consentVersion,
      answerCount: response.answerCount,
      submittedAt: response.submittedAt,
      aiCheckStatus: response.aiCheckStatus,
      aiFlags: response.aiFlags,
      aiCheckedAt: response.aiCheckedAt,
      aiCheckErrorKind: response.aiCheckErrorKind,
      reviewStatus: response.reviewStatus,
      reviewedAt: response.reviewedAt,
      reviewedByName: response.reviewedByName,
    },
    canRetryAiCheck: canRetryInterviewAiCheck(response, now),
    now: now.toISOString(),
  };
});

function responsePath(target: {
  found: { interview: { id: number } };
  response: { id: number };
}) {
  return `/admin/interviews/${target.found.interview.id}/responses/${target.response.id}`;
}

export const actions = {
  // レポートに含める・含めない。判断が変わったときだけ記録する（本文は残さない）。
  review: defineHandler.withValidator({ body: interviewReviewFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const target = await findTarget(c);
      if (!target) {
        return c.notFound();
      }
      const changed = await reviewInterviewResponse(
        db,
        target.response.id,
        body.decision,
        admin,
        new Date()
      );
      const action =
        body.decision === "included"
          ? "interview_response_included"
          : "interview_response_excluded";
      if (changed) {
        await recordAuditLog(
          db,
          interviewResponseAuditEntry(
            admin,
            {
              id: target.response.id,
              billLabel: formatBillAuditLabel(target.found.bill),
              submittedAt: target.response.submittedAt,
            },
            action
          )
        );
      }
      return redirectWithNotice(c, responsePath(target), {
        kind: changed ? action : "already_done",
      });
    }
  ),

  // AI の確認をやり直す（失敗したとき・長く「まだ」のままのとき）。
  retryAiCheck: defineHandler(async (c) => {
    requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    if (!canRetryInterviewAiCheck(target.response, new Date())) {
      return redirectWithNotice(c, responsePath(target), {
        kind: "already_done",
      });
    }
    const result = await retryInterviewModeration(
      db,
      createInterviewAiIfAvailable(env),
      { responseId: target.response.id, billId: target.found.bill.id },
      { now: () => new Date() }
    );
    return redirectWithNotice(c, responsePath(target), {
      kind:
        "ok" in result && result.ok
          ? "interview_ai_check_done"
          : "interview_ai_check_failed",
    });
  }),

  // 回答を消す（取り消せない）。記録には、回答の番号と受け付けた日時だけを残す。
  delete: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    const deleted = await deleteInterviewResponse(db, target.response.id);
    if (deleted) {
      await recordAuditLog(
        db,
        interviewResponseAuditEntry(
          admin,
          {
            id: deleted.id,
            billLabel: formatBillAuditLabel(target.found.bill),
            submittedAt: deleted.submittedAt,
          },
          "interview_response_deleted"
        )
      );
    }
    return redirectWithNotice(
      c,
      `/admin/interviews/${target.found.interview.id}`,
      { kind: deleted ? "interview_response_deleted" : "already_done" }
    );
  }),
};

export const head = defineHead(() => {
  return {
    title: "AI インタビューの回答 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
