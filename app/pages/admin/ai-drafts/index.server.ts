import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import type { RouteUrl } from "void/routes";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  findRecentAiDraftRuns,
  summarizeAiDraftUsage,
} from "#src/features/ai-drafts/server/repositories/ai-draft-repository.ts";
import { findRecentAiDraftBatches } from "#src/features/ai-drafts/server/repositories/ai-draft-batch-repository.ts";
import { reconcileAiDraftBatches } from "#src/features/ai-drafts/server/services/ai-draft-batches.ts";
import { reconcileAiDraftRuns } from "#src/features/ai-drafts/server/services/ai-draft-runs.ts";
import { toAiDraftBatchView } from "#src/features/ai-drafts/shared/utils/ai-draft-batch-views.ts";
import { AI_DRAFT_MODEL } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import {
  startOfJapanMonthUtc,
  toAiDraftRunView,
} from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { summarizeChatUsage } from "#src/features/bill-chat/server/repositories/chat-request-repository.ts";
import { CHAT_MODEL } from "#src/features/bill-chat/shared/types/chat-values.ts";
import {
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HOURLY_LIMIT,
  CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD,
  CHAT_SITE_DAILY_REQUEST_LIMIT,
} from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import { japanDayWindow } from "#src/features/bill-chat/shared/utils/decide-chat-intake.ts";
import {
  findRecentInterviewReportRuns,
  summarizeInterviewReportUsage,
} from "#src/features/bill-interviews/server/repositories/interview-report-run-repository.ts";
import { reconcileInterviewReportRuns } from "#src/features/bill-interviews/server/services/interview-report-runs.ts";
import { INTERVIEW_REPORT_MODEL } from "#src/features/bill-interviews/shared/types/interview-report-values.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import {
  findRecentQuestionSummaryRuns,
  summarizeQuestionSummaryUsage,
} from "#src/features/question-summaries/server/repositories/question-summary-run-repository.ts";
import { reconcileQuestionSummaryRuns } from "#src/features/question-summaries/server/services/question-summary-runs.ts";
import { QUESTION_SUMMARY_MODEL } from "#src/features/question-summaries/shared/types/question-summary-values.ts";
import { formatQuestionSummaryAuditLabel } from "#src/features/question-summaries/shared/utils/question-summary-audit-entries.ts";
import GenerateExplanationDraft from "../../../workflows/generate-explanation-draft.ts";
import GenerateExplanationDraftsBatch from "../../../workflows/generate-explanation-drafts-batch.ts";
import GenerateInterviewReport from "../../../workflows/generate-interview-report.ts";
import GenerateQuestionSummary from "../../../workflows/generate-question-summary.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  await reconcileAiDraftRuns(
    db,
    async (id) => {
      const instance = await GenerateExplanationDraft.get(id);
      return instance.status();
    },
    now
  );
  await reconcileAiDraftBatches(
    db,
    async (id) => {
      const instance = await GenerateExplanationDraftsBatch.get(id);
      return instance.status();
    },
    now
  );
  await reconcileQuestionSummaryRuns(
    db,
    async (id) => {
      const instance = await GenerateQuestionSummary.get(id);
      return instance.status();
    },
    now
  );
  await reconcileInterviewReportRuns(
    db,
    async (id) => {
      const instance = await GenerateInterviewReport.get(id);
      return instance.status();
    },
    now
  );
  const month = startOfJapanMonthUtc(now);
  const today = japanDayWindow(now);
  const [
    shell,
    runs,
    usage,
    summaryRuns,
    summaryUsage,
    reportRuns,
    reportUsage,
    batches,
    chatMonth,
    chatToday,
  ] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findRecentAiDraftRuns(db, 50),
    summarizeAiDraftUsage(db, month.startedFrom),
    findRecentQuestionSummaryRuns(db, 50),
    summarizeQuestionSummaryUsage(db, month.startedFrom),
    findRecentInterviewReportRuns(db, 50),
    summarizeInterviewReportUsage(db, month.startedFrom),
    findRecentAiDraftBatches(db, { limit: 10 }),
    summarizeChatUsage(db, month.startedFrom),
    summarizeChatUsage(db, today.startedFrom),
  ]);
  const chatAvailability = checkAiAvailability(env, CHAT_MODEL);
  const toChatView = (summary: typeof chatMonth) => ({
    requests: summary.requests,
    answered: summary.answered,
    notAnswered: summary.notAnswered,
    refused: summary.refused,
    inputTokens: summary.inputTokens.toLocaleString("ja-JP"),
    outputTokens: summary.outputTokens.toLocaleString("ja-JP"),
    cost: formatMicroUsd(summary.estimatedCostMicroUsd),
  });
  const availability = checkAiAvailability(env, AI_DRAFT_MODEL);
  // 議案の解説・質問の要約・インタビューのレポートの実行を、新しい順に1つの一覧にする。
  const allRuns = [
    ...runs.map((run) => ({
      ...toAiDraftRunView(run),
      target: {
        href: `/admin/bills/${run.bill.id}` as RouteUrl,
        label: `解説: ${formatBillAuditLabel(run.bill)}${run.batchId === null ? "" : "（まとめて）"}`,
      },
    })),
    ...summaryRuns.map((run) => ({
      ...toAiDraftRunView({ ...run, sources: [run.source] }),
      target: {
        href: `/admin/question-summaries/${run.target.summaryId}` as RouteUrl,
        label: `要約: ${formatQuestionSummaryAuditLabel({
          sessionName: formatAssemblySessionName(run.target.session),
          kind: run.target.kind,
          speakerName: run.target.speakerName,
        })}`,
      },
    })),
    ...reportRuns.map((run) => ({
      ...toAiDraftRunView({
        ...run,
        sources: run.responseIds,
        sourceTextLength: run.materialLength,
      }),
      sourceLabel: "材料の回答",
      target: {
        href: `/admin/interviews/${run.interviewId}/report` as RouteUrl,
        label: `レポート: ${formatBillAuditLabel(run.bill)}`,
      },
    })),
  ]
    .sort((a, b) =>
      a.startedAt === b.startedAt ? 0 : a.startedAt < b.startedAt ? 1 : -1
    )
    .slice(0, 50);
  return {
    shell,
    modelIds: [
      ...new Set([
        AI_DRAFT_MODEL,
        QUESTION_SUMMARY_MODEL,
        INTERVIEW_REPORT_MODEL,
      ]),
    ],
    missing: availability.available ? [] : availability.missing,
    month: {
      label: month.label,
      runs: usage.runs + summaryUsage.runs + reportUsage.runs,
      inputTokens: (
        usage.inputTokens +
        summaryUsage.inputTokens +
        reportUsage.inputTokens
      ).toLocaleString("ja-JP"),
      outputTokens: (
        usage.outputTokens +
        summaryUsage.outputTokens +
        reportUsage.outputTokens
      ).toLocaleString("ja-JP"),
      cost: formatMicroUsd(
        usage.estimatedCostMicroUsd +
          summaryUsage.estimatedCostMicroUsd +
          reportUsage.estimatedCostMicroUsd
      ),
    },
    chat: {
      modelId: CHAT_MODEL,
      missing: chatAvailability.available ? [] : chatAvailability.missing,
      month: toChatView(chatMonth),
      today: toChatView(chatToday),
      limits: {
        sessionHourly: CHAT_SESSION_HOURLY_LIMIT,
        sessionDaily: CHAT_SESSION_DAILY_LIMIT,
        siteDailyRequests: CHAT_SITE_DAILY_REQUEST_LIMIT,
        siteDailyCost: formatMicroUsd(CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD),
      },
    },
    runs: allRuns,
    batches: batches.map((batch) => ({
      ...toAiDraftBatchView(batch, now),
      sessionName: formatAssemblySessionName(batch.session),
    })),
    now: now.toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "AI の下書き - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
