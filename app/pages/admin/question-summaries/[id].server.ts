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
import { toAiDraftRunView } from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { QUESTION_SUMMARY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { QUESTION_KIND_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";
import { getPublicQuestionNoticeListPath } from "#src/features/question-notices/shared/utils/public-question-notice-paths.ts";
import {
  publishQuestionSummary,
  saveQuestionSummaryDraft,
  replaceQuestionSummaryDraft,
  unpublishQuestionSummary,
} from "#src/features/question-summaries/server/repositories/question-summary-repository.ts";
import {
  findAiQuestionSummaryDraft,
  findLatestAiQuestionSummaryDraft,
  findQuestionSummaryRunsForSummary,
  findRunningQuestionSummaryRun,
  markAiQuestionSummaryDraftImported,
} from "#src/features/question-summaries/server/repositories/question-summary-run-repository.ts";
import {
  getQuestionSummaryPurgePaths,
  loadAdminQuestionSummary,
} from "#src/features/question-summaries/server/services/admin-question-summaries.ts";
import {
  reconcileQuestionSummaryRuns,
  startQuestionSummaryDraft,
} from "#src/features/question-summaries/server/services/question-summary-runs.ts";
import {
  QUESTION_SUMMARY_COPIED_RUN_MAX,
  QUESTION_SUMMARY_MODEL,
} from "#src/features/question-summaries/shared/types/question-summary-values.ts";
import { questionSummaryAuditEntry } from "#src/features/question-summaries/shared/utils/question-summary-audit-entries.ts";
import {
  questionSummaryAiImportFormSchema,
  questionSummaryAiStartFormSchema,
  questionSummaryEditFormSchema,
  questionSummaryPublishFormSchema,
} from "#src/features/question-summaries/shared/utils/question-summary-form.ts";
import {
  countQuestionSummaryWarnings,
  toSummaryItems,
} from "#src/features/question-summaries/shared/utils/question-summary-output.ts";
import { hasUnpublishedSummaryChanges } from "#src/features/question-summaries/shared/utils/question-summary-views.ts";
import GenerateQuestionSummary from "../../../workflows/generate-question-summary.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const publishFormSchema = questionSummaryPublishFormSchema(
  QUESTION_SUMMARY_PUBLISH_CHECKLIST
);

async function findTarget(c: Context) {
  const { id } = c.req.param() as PageParams<"/admin/question-summaries/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  if (!parsed.success) {
    return null;
  }
  return loadAdminQuestionSummary(db, parsed.data);
}

function editPath(id: number): string {
  return `/admin/question-summaries/${id}`;
}

type Target = NonNullable<Awaited<ReturnType<typeof findTarget>>>;

/** 操作の記録に残す、どの会期のだれの要約か（要約と会議録の本文は残さない）。 */
function auditInput(target: Target) {
  return {
    summaryId: target.summary.id,
    sessionName: formatAssemblySessionName(target.session),
    kind: target.summary.kind,
    speakerName: target.summary.speakerName,
  };
}

/** 要約を出している公開ページのキャッシュを消す。 */
async function purgeSummaryPages(target: Target): Promise<void> {
  await purgeCache({
    paths: getQuestionSummaryPurgePaths(target.session, target.notice),
  });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  // 「実行中」のままの AI の記録は、Workflow の状態を確かめて直してから出す。
  await reconcileQuestionSummaryRuns(
    db,
    async (id) => {
      const instance = await GenerateQuestionSummary.get(id);
      return instance.status();
    },
    now
  );
  const target = await findTarget(c);
  if (!target) {
    return c.notFound();
  }
  const { summary, session, notice } = target;
  const [shell, running, aiDraft, aiRuns] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findRunningQuestionSummaryRun(db, summary.id),
    findLatestAiQuestionSummaryDraft(db, summary.id),
    findQuestionSummaryRunsForSummary(db, summary.id, 10),
  ]);
  const availability = checkAiAvailability(env, QUESTION_SUMMARY_MODEL);
  return {
    shell,
    summary: {
      id: summary.id,
      kind: summary.kind,
      kindLabel: QUESTION_KIND_LABELS[summary.kind],
      speakerName: summary.speakerName,
      items: summary.items,
      source: summary.source,
      origin: summary.origin,
      publishStatus: summary.publishStatus,
      revision: summary.revision,
      updatedAt: summary.updatedAt,
      publishedAt: summary.publishedAt,
      hasUnpublishedChanges: hasUnpublishedSummaryChanges(summary),
    },
    session: { id: session.id, name: formatAssemblySessionName(session) },
    notice: notice && {
      speakingOn: notice.speakingOn,
      speakingOrder: notice.speakingOrder,
      factionLabel: notice.factionLabel,
      topics: notice.topics.map((topic) => topic.title),
    },
    publicPath: notice ? getPublicQuestionNoticeListPath(session) : null,
    ai: {
      modelId: QUESTION_SUMMARY_MODEL,
      // 足りない環境変数の名前（値は出さない）。そろっていれば空。
      missing: availability.available ? [] : availability.missing,
      running: running && {
        startedAt: running.startedAt,
        actorName: running.actorName,
      },
      draft: aiDraft && {
        id: aiDraft.id,
        items: aiDraft.items,
        gaps: aiDraft.gaps,
        warnings: countQuestionSummaryWarnings(
          aiDraft.items,
          QUESTION_SUMMARY_COPIED_RUN_MAX
        ),
        createdAt: aiDraft.createdAt,
        importedAt: aiDraft.importedAt,
        importedByName: aiDraft.importedByName,
        modelId: aiDraft.run.modelId,
        actorName: aiDraft.run.actorName,
        source: aiDraft.run.source,
      },
      runs: aiRuns.map((run) =>
        toAiDraftRunView({ ...run, sources: [run.source] })
      ),
      copiedRunMax: QUESTION_SUMMARY_COPIED_RUN_MAX,
    },
    now: now.toISOString(),
  };
});

export const actions = {
  // 書きかけの版を保存する。公開ページは変わらないので、キャッシュは消さない。
  save: defineHandler.withValidator({ body: questionSummaryEditFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const target = await findTarget(c);
      if (!target) {
        return c.notFound();
      }
      await saveQuestionSummaryDraft(db, target.summary.id, body);
      return redirectWithNotice(c, editPath(target.summary.id), {
        kind: "question_summary_saved",
      });
    }
  ),

  // 公開の前に確かめる項目のすべてにチェックしたうえで、書きかけの版を公開する。
  publish: defineHandler.withValidator({ body: publishFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const target = await findTarget(c);
      if (!target) {
        return c.notFound();
      }
      const path = editPath(target.summary.id);
      const outcome = await publishQuestionSummary(db, {
        id: target.summary.id,
        checkedRevision: body.checkedRevision,
      });
      switch (outcome.kind) {
        case "not_found":
          return redirectWithNotice(c, path, { kind: "not_found" });
        case "stale":
          return redirectWithNotice(c, path, {
            kind: "question_summary_stale",
          });
        case "incomplete":
          return redirectWithNotice(c, path, {
            kind: "question_summary_incomplete",
          });
        case "published":
        case "updated":
          await recordAuditLog(
            db,
            questionSummaryAuditEntry(
              admin,
              auditInput(target),
              outcome.kind === "published"
                ? "question_summary_published"
                : "question_summary_updated"
            )
          );
          await purgeSummaryPages(target);
          return redirectWithNotice(c, path, {
            kind:
              outcome.kind === "published"
                ? "question_summary_published"
                : "question_summary_updated",
          });
      }
    }
  ),

  // 非公開（下書き）に戻す。公開ページから外れる。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    const changed = await unpublishQuestionSummary(db, target.summary.id);
    if (changed) {
      await recordAuditLog(
        db,
        questionSummaryAuditEntry(
          admin,
          auditInput(target),
          "question_summary_unpublished"
        )
      );
      await purgeSummaryPages(target);
    }
    return redirectWithNotice(c, editPath(target.summary.id), {
      kind: changed ? "question_summary_unpublished" : "not_found",
    });
  }),

  // AI に、貼った会議録の本文から要約の下書きを作らせる。できた下書きは候補として残すだけで、
  // 書きかけの版にも公開ページにも出ない（キャッシュは消さない）。
  startAi: defineHandler.withValidator({
    body: questionSummaryAiStartFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    const path = editPath(target.summary.id);
    // 発言通告の版から外れた発言者は、通告の項目を渡せないので作らない。
    if (!target.notice) {
      return redirectWithNotice(c, path, { kind: "not_found" });
    }
    if (!checkAiAvailability(env, QUESTION_SUMMARY_MODEL).available) {
      return redirectWithNotice(c, path, { kind: "ai_draft_unavailable" });
    }
    const started = await startQuestionSummaryDraft(
      db,
      {
        summaryId: target.summary.id,
        actor: { id: admin.id, name: admin.name },
        source: body.source,
        text: body.text,
      },
      {
        create: async ({ id, summaryId }) => {
          await GenerateQuestionSummary.create({ id, params: { summaryId } });
        },
      }
    );
    if (!started.ok) {
      return redirectWithNotice(c, path, {
        kind:
          started.reason === "running"
            ? "question_summary_ai_running"
            : "ai_draft_start_failed",
      });
    }
    // 起動したことだけを残す（会議録の本文は残さない）。
    await recordAuditLog(
      db,
      questionSummaryAuditEntry(
        admin,
        auditInput(target),
        "question_summary_ai_started"
      )
    );
    return redirectWithNotice(c, path, {
      kind: "question_summary_ai_started",
    });
  }),

  // AI の下書きを、要約の書きかけの版に取り込む（置き換える）。公開はしない。
  // 会議録からの抜き出しと検査の結果は落とし、要約の項目だけを写す。
  importAi: defineHandler.withValidator({
    body: questionSummaryAiImportFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c);
    const target = await findTarget(c);
    if (!target) {
      return c.notFound();
    }
    const path = editPath(target.summary.id);
    const draft = await findAiQuestionSummaryDraft(db, {
      draftId: body.draftId,
      summaryId: target.summary.id,
    });
    if (!draft) {
      return redirectWithNotice(c, path, { kind: "not_found" });
    }
    const replaced = await replaceQuestionSummaryDraft(db, {
      id: target.summary.id,
      checkedRevision: body.checkedRevision,
      items: toSummaryItems(draft.items),
      source: draft.run.source,
    });
    if (!replaced) {
      return redirectWithNotice(c, path, {
        kind: "question_summary_ai_stale",
      });
    }
    await markAiQuestionSummaryDraftImported(db, draft.id, admin.name);
    await recordAuditLog(
      db,
      questionSummaryAuditEntry(
        admin,
        auditInput(target),
        "question_summary_ai_imported"
      )
    );
    return redirectWithNotice(c, path, {
      kind: "question_summary_ai_imported",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "質問の要約 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
