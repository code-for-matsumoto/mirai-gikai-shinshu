import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { revalidate as purgeCache } from "void/isr";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { startOfJapanMonthUtc } from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { japanDayWindow } from "#src/features/bill-chat/shared/utils/decide-chat-intake.ts";
import {
  createInterview,
  findInterviewCandidateBills,
  findInterviewIntakeSetting,
  findInterviewsForAdmin,
  findOpenInterviewPathSources,
  setInterviewIntakeAccepting,
} from "#src/features/bill-interviews/server/repositories/interview-repository.ts";
import { summarizeInterviewUsage } from "#src/features/bill-interviews/server/repositories/interview-request-repository.ts";
import {
  INTERVIEW_MODEL,
  INTERVIEW_PILLAR_MODEL,
} from "#src/features/bill-interviews/shared/types/interview-values.ts";
import { interviewIntakeAuditEntry } from "#src/features/bill-interviews/shared/utils/interview-audit-entries.ts";
import { interviewCreateFormSchema } from "#src/features/bill-interviews/shared/utils/interview-forms.ts";
import { getPublicPathsForInterviews } from "#src/features/bill-interviews/shared/utils/interview-paths.ts";
import {
  INTERVIEW_SESSION_DAILY_LIMIT,
  INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT,
  INTERVIEW_SESSION_HOURLY_LIMIT,
  INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD,
  INTERVIEW_SITE_DAILY_REQUEST_LIMIT,
  INTERVIEW_SITE_DAILY_SUBMIT_LIMIT,
} from "#src/features/bill-interviews/shared/utils/interview-settings.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  const today = japanDayWindow(now);
  const month = startOfJapanMonthUtc(now);
  const [shell, intake, interviews, candidates, usageToday, usageMonth] =
    await Promise.all([
      loadAdminShell(db, admin, c.req.query()),
      findInterviewIntakeSetting(db),
      findInterviewsForAdmin(db),
      findInterviewCandidateBills(db),
      summarizeInterviewUsage(db, today.startedFrom),
      summarizeInterviewUsage(db, month.startedFrom),
    ]);
  const availability = checkAiAvailability(env, INTERVIEW_MODEL);
  const toUsageView = (usage: typeof usageToday) => ({
    calls: usage.calls,
    failed: usage.failed,
    submits: usage.submits,
    inputTokens: usage.inputTokens.toLocaleString("ja-JP"),
    outputTokens: usage.outputTokens.toLocaleString("ja-JP"),
    cost: formatMicroUsd(usage.estimatedCostMicroUsd),
  });
  return {
    shell,
    intake,
    missing: availability.available ? [] : availability.missing,
    modelIds: [...new Set([INTERVIEW_MODEL, INTERVIEW_PILLAR_MODEL])],
    usage: {
      monthLabel: month.label,
      today: toUsageView(usageToday),
      month: toUsageView(usageMonth),
    },
    limits: {
      sessionHourly: INTERVIEW_SESSION_HOURLY_LIMIT,
      sessionDaily: INTERVIEW_SESSION_DAILY_LIMIT,
      sessionDailySubmits: INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT,
      siteDailyRequests: INTERVIEW_SITE_DAILY_REQUEST_LIMIT,
      siteDailySubmits: INTERVIEW_SITE_DAILY_SUBMIT_LIMIT,
      siteDailyCost: formatMicroUsd(INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD),
    },
    interviews: interviews.map((item) => ({
      id: item.interview.id,
      status: item.interview.status,
      billLabel: formatBillAuditLabel(item.bill),
      billPublished: item.bill.publishStatus === "published",
      hasPublishedExplanation: item.bill.hasPublishedExplanation,
      sessionName: formatAssemblySessionName(item.session),
      openedAt: item.interview.openedAt,
      responses: item.responses,
    })),
    candidates: candidates.map((bill) => ({
      id: bill.id,
      label: `${formatAssemblySessionName(bill.session)} ${formatBillAuditLabel(bill)}`,
    })),
    now: now.toISOString(),
  };
});

async function setIntake(c: Context, accepting: boolean) {
  const admin = requireAdmin(c);
  const changed = await setInterviewIntakeAccepting(db, accepting, admin.name);
  if (changed) {
    await recordAuditLog(db, interviewIntakeAuditEntry(admin, accepting));
    // 開いているインタビューの、議案のページ（入口）とインタビューのページを消す。
    const sources = await findOpenInterviewPathSources(db);
    if (sources.length > 0) {
      await purgeCache({ paths: getPublicPathsForInterviews(sources) });
    }
  }
  return redirectWithNotice(c, "/admin/interviews", {
    kind: changed
      ? accepting
        ? "interview_intake_resumed"
        : "interview_intake_stopped"
      : "already_done",
  });
}

export const actions = {
  // 議案を選んで、インタビューを作る（閉じたまま）。
  create: defineHandler.withValidator({ body: interviewCreateFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const id = await createInterview(db, body.billId);
      if (id === null) {
        return redirectWithNotice(c, "/admin/interviews", {
          kind: "not_found",
        });
      }
      return redirectWithNotice(c, `/admin/interviews/${id}`, {
        kind: "interview_created",
      });
    }
  ),

  // サイト全体で受け付けを止める（選挙の期間など）。
  stopIntake: defineHandler(async (c) => setIntake(c, false)),

  // サイト全体の受け付けを再開する。
  resumeIntake: defineHandler(async (c) => setIntake(c, true)),
};

export const head = defineHead(() => {
  return {
    title: "AI インタビュー - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
