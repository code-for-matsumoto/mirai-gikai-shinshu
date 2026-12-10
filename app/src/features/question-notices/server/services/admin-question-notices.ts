import type { RouteUrl } from "void/routes";
import {
  type AssemblySession,
  findAssemblySessionById,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { loadPublishedRoster } from "#src/features/roster/server/services/public-roster-pages.ts";
import type { Database } from "#src/lib/database.ts";
import { getPublicQuestionNoticePaths } from "../../shared/utils/public-question-notice-paths.ts";
import { diffQuestionNotices } from "../../shared/utils/question-notice-views.ts";
import {
  type RosterMemberForLink,
  suggestMembers,
} from "../../shared/utils/speaker-links.ts";
import {
  discardDraftQuestionNoticeSnapshot,
  findDraftQuestionNoticeSnapshot,
  findPublishedQuestionNoticeSnapshot,
  findQuestionNoticeSnapshotById,
  findQuestionNoticeSnapshotsBySession,
  loadQuestionNotices,
  publishDraftQuestionNoticeSnapshot,
  type QuestionNoticeRow,
  type QuestionNoticeSnapshot,
  updateDraftSpeakerLink,
  withdrawPublishedQuestionNoticeSnapshot,
} from "../repositories/question-notice-repository.ts";
import { toRosterMembersForLink } from "./save-question-notice-import.ts";

/**
 * 名簿の氏名と一致しなかった発言者（同じ鍵の通告をまとめた1人）。
 * 確認待ち（pending）と、管理者が決めたもの（manual・unlinked。決め直せる）。
 */
export type ReviewSpeaker = {
  speakerKey: string;
  speakerName: string;
  speakerKana: string;
  factionLabel: string | null;
  memberLink: "pending" | "manual" | "unlinked";
  memberSlug: string | null;
  /** 氏名かふりがなが同じ、名簿の議員（先に出す候補）。 */
  suggestions: RosterMemberForLink[];
};

export type AdminQuestionNoticeData = {
  session: AssemblySession;
  draft: {
    snapshot: QuestionNoticeSnapshot;
    notices: QuestionNoticeRow[];
    /** 名簿と一致しなかった発言者（確認待ちが先）。 */
    reviewSpeakers: ReviewSpeaker[];
    /** 確認待ちの発言者の数（0 でないと公開できない）。 */
    pendingCount: number;
    /** 公開している版との違い（公開している版がなければ null）。 */
    diff: string[] | null;
  } | null;
  published: {
    snapshot: QuestionNoticeSnapshot;
    notices: number;
  } | null;
  snapshots: QuestionNoticeSnapshot[];
  /** 議員を選ぶ欄に出す、いま公開している名簿の議員。 */
  rosterMembers: RosterMemberForLink[];
};

function toReviewSpeakers(
  notices: QuestionNoticeRow[],
  rosterMembers: RosterMemberForLink[]
): ReviewSpeaker[] {
  const speakers = new Map<string, ReviewSpeaker>();
  for (const notice of notices) {
    if (notice.memberLink === "roster" || speakers.has(notice.speakerKey)) {
      continue;
    }
    speakers.set(notice.speakerKey, {
      speakerKey: notice.speakerKey,
      speakerName: notice.speakerName,
      speakerKana: notice.speakerKana,
      factionLabel: notice.factionLabel,
      memberLink: notice.memberLink as ReviewSpeaker["memberLink"],
      memberSlug: notice.memberSlug,
      suggestions: suggestMembers(notice, rosterMembers),
    });
  }
  const list = [...speakers.values()];
  return [
    ...list.filter((speaker) => speaker.memberLink === "pending"),
    ...list.filter((speaker) => speaker.memberLink !== "pending"),
  ];
}

function toDiffSource(notice: QuestionNoticeRow) {
  return {
    kind: notice.kind,
    speakingOn: notice.speakingOn,
    speakingOrder: notice.speakingOrder,
    speakerName: notice.speakerName,
    speakerKey: notice.speakerKey,
    topics: notice.topics.map((topic) => topic.title),
  };
}

/** 管理画面の、会期の発言通告。会期がなければ null。 */
export async function loadAdminQuestionNotices(
  db: Database,
  sessionId: number
): Promise<AdminQuestionNoticeData | null> {
  const session = await findAssemblySessionById(db, sessionId);
  if (!session) {
    return null;
  }
  const [draftSnapshot, publishedSnapshot, snapshots, roster] =
    await Promise.all([
      findDraftQuestionNoticeSnapshot(db, sessionId),
      findPublishedQuestionNoticeSnapshot(db, sessionId),
      findQuestionNoticeSnapshotsBySession(db, sessionId, 20),
      loadPublishedRoster(db),
    ]);
  const rosterMembers = toRosterMembersForLink(roster?.content ?? null);
  const publishedNotices = publishedSnapshot
    ? await loadQuestionNotices(db, publishedSnapshot.id)
    : null;
  let draft: AdminQuestionNoticeData["draft"] = null;
  if (draftSnapshot) {
    const notices = await loadQuestionNotices(db, draftSnapshot.id);
    draft = {
      snapshot: draftSnapshot,
      notices,
      reviewSpeakers: toReviewSpeakers(notices, rosterMembers),
      pendingCount: notices.filter((notice) => notice.memberLink === "pending")
        .length,
      diff: publishedNotices
        ? diffQuestionNotices(
            publishedNotices.map(toDiffSource),
            notices.map(toDiffSource)
          )
        : null,
    };
  }
  return {
    session,
    draft,
    published:
      publishedSnapshot && publishedNotices
        ? { snapshot: publishedSnapshot, notices: publishedNotices.length }
        : null,
    snapshots,
    rosterMembers,
  };
}

export type QuestionNoticeActionResult =
  | {
      ok: true;
      session: AssemblySession;
      snapshotId: number;
      purgePaths: RouteUrl[];
    }
  | { ok: false; reason: "not_found" | "pending_speakers" };

async function memberSlugsOf(
  db: Database,
  snapshotId: number | null
): Promise<(string | null)[]> {
  if (snapshotId === null) {
    return [];
  }
  const notices = await loadQuestionNotices(db, snapshotId);
  return notices.map((notice) => notice.memberSlug);
}

/**
 * 下書きの版を公開する。確認待ちの発言者が残っていれば公開しない。
 * 公開ページのキャッシュを消す URL（会期のページ・発言通告のページ・前の版と新しい版の議員のページ）を返す。
 */
export async function publishQuestionNotices(
  db: Database,
  snapshotId: number
): Promise<QuestionNoticeActionResult> {
  const published = await publishDraftQuestionNoticeSnapshot(db, snapshotId);
  if (!published.ok) {
    return published;
  }
  const session = await findAssemblySessionById(db, published.sessionId);
  if (!session) {
    return { ok: false, reason: "not_found" };
  }
  const slugs = [
    ...(await memberSlugsOf(db, snapshotId)),
    ...(await memberSlugsOf(db, published.previousId)),
  ];
  return {
    ok: true,
    session,
    snapshotId,
    purgePaths: getPublicQuestionNoticePaths(session, slugs),
  };
}

/** 公開している版を非公開に戻す。消すキャッシュの URL を返す。 */
export async function withdrawQuestionNotices(
  db: Database,
  snapshotId: number
): Promise<QuestionNoticeActionResult> {
  const snapshot = await findQuestionNoticeSnapshotById(db, snapshotId);
  if (
    !snapshot ||
    !(await withdrawPublishedQuestionNoticeSnapshot(db, snapshotId))
  ) {
    return { ok: false, reason: "not_found" };
  }
  const session = await findAssemblySessionById(db, snapshot.sessionId);
  if (!session) {
    return { ok: false, reason: "not_found" };
  }
  return {
    ok: true,
    session,
    snapshotId,
    purgePaths: getPublicQuestionNoticePaths(
      session,
      await memberSlugsOf(db, snapshotId)
    ),
  };
}

/** 下書きの版を「公開しない」にする。公開ページは変わらないので、消す URL はない。 */
export async function discardQuestionNotices(
  db: Database,
  snapshotId: number
): Promise<QuestionNoticeActionResult> {
  const snapshot = await findQuestionNoticeSnapshotById(db, snapshotId);
  if (
    !snapshot ||
    !(await discardDraftQuestionNoticeSnapshot(db, snapshotId))
  ) {
    return { ok: false, reason: "not_found" };
  }
  const session = await findAssemblySessionById(db, snapshot.sessionId);
  if (!session) {
    return { ok: false, reason: "not_found" };
  }
  return { ok: true, session, snapshotId, purgePaths: [] };
}

/**
 * 下書きの、確認待ちの発言者を結びつける。memberSlug が null なら「結びつけない」。
 * 選んだ議員が、いま公開している名簿にいなければ何もしない（0 を返す）。
 * 結びつけを変えた通告の数を返す。
 */
export async function linkQuestionNoticeSpeaker(
  db: Database,
  input: { snapshotId: number; speakerKey: string; memberSlug: string | null }
): Promise<number> {
  if (input.memberSlug !== null) {
    const roster = await loadPublishedRoster(db);
    const known = roster?.content.members.some(
      (member) => member.slug === input.memberSlug
    );
    if (!known) {
      return 0;
    }
  }
  return updateDraftSpeakerLink(db, {
    snapshotId: input.snapshotId,
    speakerKey: input.speakerKey,
    link:
      input.memberSlug === null
        ? { memberSlug: null, memberLink: "unlinked" }
        : { memberSlug: input.memberSlug, memberLink: "manual" },
  });
}
