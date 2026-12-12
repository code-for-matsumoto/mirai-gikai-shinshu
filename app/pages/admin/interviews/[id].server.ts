import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { ValidationError } from "void/handler";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findInterviewForAdmin,
  type InterviewForAdmin,
  saveInterviewSettings,
  setInterviewStatus,
} from "#src/features/bill-interviews/server/repositories/interview-repository.ts";
import {
  countInterviewResponses,
  findInterviewResponsesForAdmin,
} from "#src/features/bill-interviews/server/repositories/interview-response-repository.ts";
import { INTERVIEW_MODEL } from "#src/features/bill-interviews/shared/types/interview-values.ts";
import { interviewAuditEntry } from "#src/features/bill-interviews/shared/utils/interview-audit-entries.ts";
import {
  findOpenBlockers,
  interviewResponseQuerySchema,
  interviewSettingsFormSchema,
} from "#src/features/bill-interviews/shared/utils/interview-forms.ts";
import {
  getPublicPathsForInterview,
  interviewHref,
} from "#src/features/bill-interviews/shared/utils/interview-paths.ts";
import { INTERVIEW_RESPONSES_PAGE_SIZE } from "#src/features/bill-interviews/shared/utils/interview-settings.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import { formatBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import { formatAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function interviewIdOf(c: Context): number | null {
  const { id } = c.req.param() as PageParams<"/admin/interviews/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

async function findInterview(c: Context) {
  const id = interviewIdOf(c);
  return id === null ? null : findInterviewForAdmin(db, id);
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const found = await findInterview(c);
  if (!found) {
    return c.notFound();
  }
  const query = interviewResponseQuerySchema.parse(c.req.query());
  const filter = {
    interviewId: found.interview.id,
    reviewStatus: query.review === "all" ? undefined : query.review,
  };
  const [shell, total, counts] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    countInterviewResponses(db, filter),
    Promise.all(
      (["pending", "included", "excluded"] as const).map((reviewStatus) =>
        countInterviewResponses(db, {
          interviewId: found.interview.id,
          reviewStatus,
        })
      )
    ),
  ]);
  const pages = Math.max(1, Math.ceil(total / INTERVIEW_RESPONSES_PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const responses = await findInterviewResponsesForAdmin(db, {
    ...filter,
    limit: INTERVIEW_RESPONSES_PAGE_SIZE,
    offset: (page - 1) * INTERVIEW_RESPONSES_PAGE_SIZE,
  });
  const availability = checkAiAvailability(env, INTERVIEW_MODEL);
  const sessionSlug = formatAssemblySessionSlug(found.session);
  const billSlug = formatBillSlug({
    series: found.bill.numberSeries,
    number: found.bill.number,
  });
  return {
    shell,
    interview: {
      id: found.interview.id,
      status: found.interview.status,
      goal: found.interview.goal,
      pillars: found.interview.pillars,
      openedAt: found.interview.openedAt,
      closedAt: found.interview.closedAt,
      updatedAt: found.interview.updatedAt,
      updatedByName: found.interview.updatedByName,
    },
    bill: {
      id: found.bill.id,
      label: formatBillAuditLabel(found.bill),
      sessionName: formatAssemblySessionName(found.session),
      published: found.bill.publishStatus === "published",
      hasPublishedExplanation: found.bill.hasPublishedExplanation,
      interviewPath: interviewHref(sessionSlug, billSlug),
    },
    openBlockers: Object.values(
      findOpenBlockers({
        goal: found.interview.goal,
        pillars: found.interview.pillars,
      })
    ),
    missing: availability.available ? [] : availability.missing,
    review: query.review,
    counts: {
      pending: counts[0],
      included: counts[1],
      excluded: counts[2],
    },
    responses,
    total,
    page,
    pages,
    now: new Date().toISOString(),
  };
});

/** インタビューの公開ページ（議案のページの入口・インタビューのページ）のキャッシュを消す。 */
async function purgeInterviewPages(found: InterviewForAdmin) {
  await purgeCache({
    paths: getPublicPathsForInterview({
      bill: found.bill,
      session: found.session,
    }),
  });
}

export const actions = {
  // 聞きたいことと質問の柱を保存する。開いているときは、公開ページ（聞きたいことを出す）も消す。
  save: defineHandler.withValidator({ body: interviewSettingsFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const found = await findInterview(c);
      if (!found) {
        return c.notFound();
      }
      if (found.interview.status === "open") {
        const blockers = findOpenBlockers(body);
        if (Object.keys(blockers).length > 0) {
          throw new ValidationError(blockers);
        }
      }
      const saved = await saveInterviewSettings(
        db,
        found.interview.id,
        body,
        admin.name
      );
      if (!saved) {
        // 見ている間に開かれた（開いているときの条件を満たさない）。
        return redirectWithNotice(
          c,
          `/admin/interviews/${found.interview.id}`,
          {
            kind: "interview_open_blocked",
          }
        );
      }
      if (found.interview.status === "open") {
        await purgeInterviewPages(found);
      }
      return redirectWithNotice(c, `/admin/interviews/${found.interview.id}`, {
        kind: "interview_saved",
      });
    }
  ),

  // 開く。議案のページに入口が出る。
  open: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const found = await findInterview(c);
    if (!found) {
      return c.notFound();
    }
    const changed = await setInterviewStatus(
      db,
      found.interview.id,
      "open",
      admin.name,
      new Date()
    );
    if (!changed) {
      return redirectWithNotice(c, `/admin/interviews/${found.interview.id}`, {
        kind:
          found.interview.status === "open"
            ? "already_done"
            : "interview_open_blocked",
      });
    }
    await recordAuditLog(
      db,
      interviewAuditEntry(
        admin,
        { id: found.interview.id, billLabel: formatBillAuditLabel(found.bill) },
        "interview_opened"
      )
    );
    await purgeInterviewPages(found);
    return redirectWithNotice(c, `/admin/interviews/${found.interview.id}`, {
      kind: "interview_opened",
    });
  }),

  // 閉じる。受け付けた回答は残る。
  close: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const found = await findInterview(c);
    if (!found) {
      return c.notFound();
    }
    const changed = await setInterviewStatus(
      db,
      found.interview.id,
      "closed",
      admin.name,
      new Date()
    );
    if (changed) {
      await recordAuditLog(
        db,
        interviewAuditEntry(
          admin,
          {
            id: found.interview.id,
            billLabel: formatBillAuditLabel(found.bill),
          },
          "interview_closed"
        )
      );
      await purgeInterviewPages(found);
    }
    return redirectWithNotice(c, `/admin/interviews/${found.interview.id}`, {
      kind: changed ? "interview_closed" : "already_done",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "AI インタビュー - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
