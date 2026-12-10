import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import type { Href, PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { QUESTION_NOTICE_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { checklistFieldSchema } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  discardQuestionNotices,
  linkQuestionNoticeSpeaker,
  loadAdminQuestionNotices,
  publishQuestionNotices,
  type QuestionNoticeActionResult,
  withdrawQuestionNotices,
} from "#src/features/question-notices/server/services/admin-question-notices.ts";
import { QUESTION_KINDS } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { getPublicQuestionNoticeListPath } from "#src/features/question-notices/shared/utils/public-question-notice-paths.ts";
import { questionNoticeAuditEntry } from "#src/features/question-notices/shared/utils/question-notice-audit-entries.ts";
import { QUESTION_NOTICE_SNAPSHOT_STATUS_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";
import { groupQuestionNoticesByDay } from "#src/features/question-notices/shared/utils/question-notice-views.ts";
import {
  loadSessionSummaryStatuses,
  openQuestionSummary,
} from "#src/features/question-summaries/server/services/admin-question-summaries.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function sessionIdOf(c: { req: { param: () => unknown } }): number | null {
  const { sessionId } =
    c.req.param() as PageParams<"/admin/question-notices/[sessionId]">;
  const parsed = z.coerce.number().int().positive().safeParse(sessionId);
  return parsed.success ? parsed.data : null;
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const sessionId = sessionIdOf(c);
  const data =
    sessionId === null ? null : await loadAdminQuestionNotices(db, sessionId);
  if (!data) {
    return c.notFound();
  }
  const [shell, summaries] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    loadSessionSummaryStatuses(db, data.session.id),
  ]);
  const { session, draft, published } = data;
  return {
    shell,
    session: { id: session.id, name: formatAssemblySessionName(session) },
    draft: draft
      ? {
          id: draft.snapshot.id,
          createdAt: draft.snapshot.createdAt,
          lastConfirmedOn: isoTimestampToJapanDate(
            draft.snapshot.lastConfirmedAt
          ),
          sourceUrl: draft.snapshot.sourceUrl,
          speakerCount: draft.notices.length,
          topicCount: draft.notices.reduce(
            (sum, notice) => sum + notice.topics.length,
            0
          ),
          pendingCount: draft.pendingCount,
          reviewSpeakers: draft.reviewSpeakers,
          diff: draft.diff,
          days: groupQuestionNoticesByDay(
            draft.notices.map((notice) => ({
              kind: notice.kind,
              speakingOn: notice.speakingOn,
              speakingOrder: notice.speakingOrder,
              speakerName: notice.speakerName,
              speakerKana: notice.speakerKana,
              factionLabel: notice.factionLabel,
              memberSlug: notice.memberSlug,
              memberLink: notice.memberLink,
              topics: notice.topics.map((topic) => topic.title),
            }))
          ),
        }
      : null,
    published: published
      ? {
          id: published.snapshot.id,
          publishedAt: published.snapshot.publishedAt,
          lastConfirmedAt: published.snapshot.lastConfirmedAt,
          speakerCount: published.notices,
          publicPath: getPublicQuestionNoticeListPath(session),
        }
      : null,
    snapshots: data.snapshots.map((snapshot) => ({
      id: snapshot.id,
      status: snapshot.status,
      statusLabel: QUESTION_NOTICE_SNAPSHOT_STATUS_LABELS[snapshot.status],
      createdAt: snapshot.createdAt,
      publishedAt: snapshot.publishedAt,
      endedAt: snapshot.endedAt,
      lastConfirmedAt: snapshot.lastConfirmedAt,
    })),
    summaries: {
      speakers: summaries.speakers,
      // 発言通告の版から外れた発言者の要約（公開ページには出ない）。
      orphans: summaries.orphans.map((summary) => ({
        id: summary.id,
        kind: summary.kind,
        speakerName: summary.speakerName,
        publishStatus: summary.publishStatus,
      })),
    },
    rosterMembers: data.rosterMembers.map((member) => ({
      slug: member.slug,
      name: member.name,
      kana: member.kana,
    })),
    now: new Date().toISOString(),
  };
});

const snapshotSchema = z.object({
  snapshotId: z.coerce.number().int().positive(),
});

const publishSchema = snapshotSchema.extend({
  checklist: checklistFieldSchema(QUESTION_NOTICE_PUBLISH_CHECKLIST),
});

const linkSchema = snapshotSchema.extend({
  speakerKey: z.string().min(1).max(200),
  memberSlug: z
    .string({ error: "議員を選んでください" })
    .regex(/^[a-z0-9-]+$/, { error: "議員を選んでください" }),
});

const unlinkSchema = snapshotSchema.extend({
  speakerKey: z.string().min(1).max(200),
});

const openSummarySchema = z.object({
  kind: z.enum(QUESTION_KINDS),
  speakerKey: z.string().min(1).max(200),
});

function pathOf(c: { req: { param: () => unknown } }): string {
  return `/admin/question-notices/${sessionIdOf(c) ?? ""}`;
}

/** 状態が変わったときだけ、操作の記録に残し、公開ページのキャッシュを消す。 */
async function afterChange(
  admin: { id: string; name: string },
  result: Extract<QuestionNoticeActionResult, { ok: true }>,
  action:
    | "question_notices_published"
    | "question_notices_unpublished"
    | "question_notices_discarded"
): Promise<void> {
  await recordAuditLog(
    db,
    questionNoticeAuditEntry(
      admin,
      {
        snapshotId: result.snapshotId,
        sessionName: formatAssemblySessionName(result.session),
      },
      action
    )
  );
  if (result.purgePaths.length > 0) {
    await purgeCache({ paths: result.purgePaths });
  }
}

export const actions = {
  // 発言者の質問の要約の画面を開く（まだなければ、空の下書きを作る）。公開ページは変わらない。
  openSummary: defineHandler.withValidator({ body: openSummarySchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const sessionId = sessionIdOf(c);
      const summary =
        sessionId === null
          ? null
          : await openQuestionSummary(db, { sessionId, ...body });
      if (!summary) {
        return redirectWithNotice(c, pathOf(c), { kind: "not_found" });
      }
      return c.redirect(`/admin/question-summaries/${summary.id}` as Href);
    }
  ),

  // 確認待ちの発言者を、名簿の議員に結びつける（同じ表記の氏名は、次の版でも同じ議員にする）。
  linkSpeaker: defineHandler.withValidator({ body: linkSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const count = await linkQuestionNoticeSpeaker(db, body);
      return redirectWithNotice(c, pathOf(c), {
        kind: "speaker_linked",
        count,
      });
    }
  ),

  // 発言者を、議員のページに結びつけない（名簿にいない人など）。
  unlinkSpeaker: defineHandler.withValidator({ body: unlinkSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const count = await linkQuestionNoticeSpeaker(db, {
        ...body,
        memberSlug: null,
      });
      return redirectWithNotice(c, pathOf(c), {
        kind: "speaker_linked",
        count,
      });
    }
  ),

  // 下書きの版を公開する。確かめる項目（1・5・6）のすべてにチェックしていること。
  publish: defineHandler.withValidator({ body: publishSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await publishQuestionNotices(db, body.snapshotId);
      if (!result.ok) {
        return redirectWithNotice(c, pathOf(c), {
          kind:
            result.reason === "pending_speakers"
              ? "question_notices_pending"
              : "not_found",
        });
      }
      await afterChange(admin, result, "question_notices_published");
      return redirectWithNotice(c, pathOf(c), {
        kind: "question_notices_published",
      });
    }
  ),

  // 下書きの版を「公開しない」にする。
  discard: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await discardQuestionNotices(db, body.snapshotId);
      if (!result.ok) {
        return redirectWithNotice(c, pathOf(c), { kind: "not_found" });
      }
      await afterChange(admin, result, "question_notices_discarded");
      return redirectWithNotice(c, pathOf(c), {
        kind: "question_notices_discarded",
      });
    }
  ),

  // 公開している版を非公開に戻す。公開ページから外れる。
  unpublish: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await withdrawQuestionNotices(db, body.snapshotId);
      if (!result.ok) {
        return redirectWithNotice(c, pathOf(c), { kind: "not_found" });
      }
      await afterChange(admin, result, "question_notices_unpublished");
      return redirectWithNotice(c, pathOf(c), {
        kind: "question_notices_unpublished",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "発言通告の確認 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
