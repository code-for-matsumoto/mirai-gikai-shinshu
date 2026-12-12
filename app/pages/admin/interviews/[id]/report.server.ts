import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { env } from "void/env";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { checkAiAvailability } from "#src/features/ai/server/ai-availability.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { toAiDraftRunView } from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { formatAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findInterviewForAdmin,
  type InterviewForAdmin,
} from "#src/features/bill-interviews/server/repositories/interview-repository.ts";
import {
  findInterviewReportForAdmin,
  type InterviewReport,
  publishInterviewReport,
  saveInterviewReportDraft,
  unpublishInterviewReport,
} from "#src/features/bill-interviews/server/repositories/interview-report-repository.ts";
import {
  findInterviewReportRunsForInterview,
  findRunningInterviewReportRun,
} from "#src/features/bill-interviews/server/repositories/interview-report-run-repository.ts";
import {
  findInterviewResponseTextsByIds,
  summarizeIncludedInterviewResponses,
} from "#src/features/bill-interviews/server/repositories/interview-response-repository.ts";
import {
  reconcileInterviewReportRuns,
  startInterviewReport,
} from "#src/features/bill-interviews/server/services/interview-report-runs.ts";
import {
  INTERVIEW_REPORT_FEW_RESPONSES,
  INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES,
  INTERVIEW_REPORT_MODEL,
  MAX_INTERVIEW_REPORT_MATERIAL_LENGTH,
  MAX_INTERVIEW_REPORT_RESPONSES,
} from "#src/features/bill-interviews/shared/types/interview-report-values.ts";
import { interviewReportAuditEntry } from "#src/features/bill-interviews/shared/utils/interview-audit-entries.ts";
import {
  getPublicPathsForInterview,
  interviewReportHref,
} from "#src/features/bill-interviews/shared/utils/interview-paths.ts";
import {
  interviewReportEditFormSchema,
  interviewReportPublishFormSchema,
} from "#src/features/bill-interviews/shared/utils/interview-report-form.ts";
import {
  decideInterviewReportStart,
  estimateInterviewReportCostMicroUsd,
} from "#src/features/bill-interviews/shared/utils/interview-report-material.ts";
import {
  findInterviewReportWarnings,
  participantTexts,
} from "#src/features/bill-interviews/shared/utils/interview-report-output.ts";
import {
  formatInterviewReportPeriod,
  hasUnpublishedReportChanges,
  interviewReportStanceRows,
} from "#src/features/bill-interviews/shared/utils/interview-report-views.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import { formatBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import GenerateInterviewReport from "../../../../workflows/generate-interview-report.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function interviewIdOf(c: Context): number | null {
  const { id } = c.req.param() as PageParams<"/admin/interviews/[id]/report">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

async function findInterview(c: Context): Promise<InterviewForAdmin | null> {
  const id = interviewIdOf(c);
  return id === null ? null : findInterviewForAdmin(db, id);
}

function reportPath(interviewId: number): string {
  return `/admin/interviews/${interviewId}/report`;
}

function auditTarget(found: InterviewForAdmin) {
  return {
    id: found.interview.id,
    billLabel: formatBillAuditLabel(found.bill),
  };
}

/**
 * レポートの欄ごとの、回答の文の写しの疑いと、連絡先らしい文字。材料にした回答（いまも残って
 * いるもの）の文と照らす。本文は返さない（欄の名前と長さだけ）。
 */
async function checkReport(interviewId: number, report: InterviewReport) {
  const texts = await findInterviewResponseTextsByIds(
    db,
    interviewId,
    report.materialResponseIds
  );
  return {
    warnings: findInterviewReportWarnings(
      report.content,
      participantTexts(texts)
    ),
    remainingMaterial: texts.length,
  };
}

/** レポートを出している公開ページ（議案・インタビュー・レポートのページ）のキャッシュを消す。 */
async function purgeReportPages(found: InterviewForAdmin): Promise<void> {
  await purgeCache({
    paths: getPublicPathsForInterview({
      bill: found.bill,
      session: found.session,
    }),
  });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  // 「実行中」のままの記録は、Workflow の状態を確かめて直してから出す。
  await reconcileInterviewReportRuns(
    db,
    async (id) => {
      const instance = await GenerateInterviewReport.get(id);
      return instance.status();
    },
    now
  );
  const found = await findInterview(c);
  if (!found) {
    return c.notFound();
  }
  const interviewId = found.interview.id;
  const [shell, report, running, runs, material] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findInterviewReportForAdmin(db, interviewId),
    findRunningInterviewReportRun(db, interviewId),
    findInterviewReportRunsForInterview(db, interviewId, 10),
    summarizeIncludedInterviewResponses(db, interviewId),
  ]);
  const checked = report ? await checkReport(interviewId, report) : null;
  const availability = checkAiAvailability(env, INTERVIEW_REPORT_MODEL);
  const decision = decideInterviewReportStart({
    responseCount: material.responseIds.length,
    materialLength: material.materialLength,
  });
  const sessionSlug = formatAssemblySessionSlug(found.session);
  const billSlug = formatBillSlug({
    series: found.bill.numberSeries,
    number: found.bill.number,
  });
  return {
    shell,
    interview: { id: interviewId, status: found.interview.status },
    bill: {
      id: found.bill.id,
      label: formatBillAuditLabel(found.bill),
      sessionName: formatAssemblySessionName(found.session),
      published: found.bill.publishStatus === "published",
      reportPath: interviewReportHref(sessionSlug, billSlug),
    },
    material: {
      responseCount: material.responseIds.length,
      materialLength: material.materialLength,
      decision,
      estimatedCost: formatMicroUsd(
        estimateInterviewReportCostMicroUsd(
          INTERVIEW_REPORT_MODEL,
          material.materialLength
        )
      ),
      limits: {
        fewResponses: INTERVIEW_REPORT_FEW_RESPONSES,
        minPublishResponses: INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES,
        maxResponses: MAX_INTERVIEW_REPORT_RESPONSES,
        maxLength: MAX_INTERVIEW_REPORT_MATERIAL_LENGTH,
      },
    },
    ai: {
      modelId: INTERVIEW_REPORT_MODEL,
      // 足りない環境変数の名前（値は出さない）。そろっていれば空。
      missing: availability.available ? [] : availability.missing,
      running: running && {
        startedAt: running.startedAt,
        actorName: running.actorName,
      },
      runs: runs.map((run) => ({
        ...toAiDraftRunView({
          ...run,
          sources: run.responseIds,
          sourceTextLength: run.materialLength,
        }),
        sourceLabel: "材料の回答",
      })),
    },
    report: report && {
      content: report.content,
      stats: report.stats,
      period: formatInterviewReportPeriod(report.stats),
      stanceRows: interviewReportStanceRows(report.stats),
      publishStatus: report.publishStatus,
      revision: report.revision,
      generatedAt: report.generatedAt,
      modelId: report.modelId,
      editedByName: report.editedByName,
      updatedAt: report.updatedAt,
      publishedAt: report.publishedAt,
      hasUnpublishedChanges: hasUnpublishedReportChanges(report),
      warnings: checked?.warnings ?? { copied: [], contacts: [], counts: [] },
      removedMaterial: Math.max(
        0,
        report.stats.responseCount - (checked?.remainingMaterial ?? 0)
      ),
    },
    now: now.toISOString(),
  };
});

export const actions = {
  // AI にレポートを作らせる。材料は、いま「含める」とした回答だけ。できたレポートは書きかけの
  // 版に入るだけで、公開ページは変わらない（キャッシュは消さない）。
  start: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const found = await findInterview(c);
    if (!found) {
      return c.notFound();
    }
    const path = reportPath(found.interview.id);
    if (!checkAiAvailability(env, INTERVIEW_REPORT_MODEL).available) {
      return redirectWithNotice(c, path, { kind: "ai_draft_unavailable" });
    }
    const started = await startInterviewReport(
      db,
      {
        interviewId: found.interview.id,
        actor: { id: admin.id, name: admin.name },
      },
      {
        create: async ({ id, runId }) => {
          await GenerateInterviewReport.create({ id, params: { runId } });
        },
      }
    );
    if (!started.ok) {
      return redirectWithNotice(c, path, {
        kind:
          started.reason === "running"
            ? "interview_report_running"
            : started.reason === "no_responses"
              ? "interview_report_no_material"
              : started.reason === "start_failed"
                ? "ai_draft_start_failed"
                : "interview_report_too_large",
      });
    }
    // 起動したことだけを残す（回答の本文は残さない）。
    await recordAuditLog(
      db,
      interviewReportAuditEntry(
        admin,
        auditTarget(found),
        "interview_report_started"
      )
    );
    return redirectWithNotice(c, path, {
      kind: "interview_report_started",
      count: started.responseCount,
    });
  }),

  // 書きかけの版を保存する。公開ページは変わらないので、キャッシュは消さない。
  save: defineHandler.withValidator({ body: interviewReportEditFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const found = await findInterview(c);
      if (!found) {
        return c.notFound();
      }
      const path = reportPath(found.interview.id);
      const saved = await saveInterviewReportDraft(db, {
        interviewId: found.interview.id,
        checkedRevision: body.checkedRevision,
        content: body.content,
        editorName: admin.name,
      });
      return redirectWithNotice(c, path, {
        kind: saved ? "interview_report_saved" : "interview_report_stale",
      });
    }
  ),

  // 公開の前に確かめる項目のすべてにチェックしたうえで、書きかけの版を公開する。
  // 回答の文を長く写している疑いのある欄が残っている・もとにした回答が公開できる数に
  // 足りなければ、公開しない。
  publish: defineHandler.withValidator({
    body: interviewReportPublishFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c);
    const found = await findInterview(c);
    if (!found) {
      return c.notFound();
    }
    const path = reportPath(found.interview.id);
    const report = await findInterviewReportForAdmin(db, found.interview.id);
    if (!report) {
      return redirectWithNotice(c, path, { kind: "not_found" });
    }
    if (report.revision !== body.checkedRevision) {
      return redirectWithNotice(c, path, { kind: "interview_report_stale" });
    }
    if (report.stats.responseCount < INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES) {
      return redirectWithNotice(c, path, {
        kind: "interview_report_too_few_responses",
      });
    }
    const { warnings } = await checkReport(found.interview.id, report);
    if (warnings.copied.length > 0) {
      return redirectWithNotice(c, path, { kind: "interview_report_copied" });
    }
    const outcome = await publishInterviewReport(db, {
      interviewId: found.interview.id,
      checkedRevision: body.checkedRevision,
    });
    switch (outcome.kind) {
      case "not_found":
        return redirectWithNotice(c, path, { kind: "not_found" });
      case "stale":
        return redirectWithNotice(c, path, { kind: "interview_report_stale" });
      case "too_few_responses":
        return redirectWithNotice(c, path, {
          kind: "interview_report_too_few_responses",
        });
      case "published":
      case "updated": {
        const action =
          outcome.kind === "published"
            ? "interview_report_published"
            : "interview_report_updated";
        await recordAuditLog(
          db,
          interviewReportAuditEntry(admin, auditTarget(found), action)
        );
        await purgeReportPages(found);
        return redirectWithNotice(c, path, { kind: action });
      }
    }
  }),

  // 非公開（下書き）に戻す。公開ページから外れる。書きかけの版は残る。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const found = await findInterview(c);
    if (!found) {
      return c.notFound();
    }
    const changed = await unpublishInterviewReport(db, found.interview.id);
    if (changed) {
      await recordAuditLog(
        db,
        interviewReportAuditEntry(
          admin,
          auditTarget(found),
          "interview_report_unpublished"
        )
      );
      await purgeReportPages(found);
    }
    return redirectWithNotice(c, reportPath(found.interview.id), {
      kind: changed ? "interview_report_unpublished" : "already_done",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "AI インタビューのレポート - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
