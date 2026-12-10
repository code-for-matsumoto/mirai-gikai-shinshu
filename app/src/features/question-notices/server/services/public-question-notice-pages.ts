import {
  type AssemblySession,
  findAssemblySessionByTerm,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  formatAssemblySessionSlug,
  parseAssemblySessionSlug,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import {
  loadPublishedSummariesForMemberNotices,
  loadPublishedSummariesForSession,
  memberSummaryKey,
} from "#src/features/question-summaries/server/services/public-question-summaries.ts";
import {
  type PublicQuestionSummary,
  questionSummaryKey,
} from "#src/features/question-summaries/shared/utils/question-summary-views.ts";
import { loadPublishedRoster } from "#src/features/roster/server/services/public-roster-pages.ts";
import type { Database } from "#src/lib/database.ts";
import {
  groupQuestionNoticesByDay,
  type QuestionNoticeDay,
  type QuestionNoticeItem,
} from "../../shared/utils/question-notice-views.ts";
import {
  findPublishedQuestionNotices,
  findPublishedQuestionNoticesForMember,
  type QuestionNoticeRow,
} from "../repositories/question-notice-repository.ts";

/*
 * 公開ページ（会期の発言通告・議員のページの発言通告）に渡すデータを組み立てる。
 * 公開している版だけを読む（findPublished…）。画面に要る値だけを渡し、
 * 管理用の列（結びつけの状態・発言者の鍵）は渡さない。
 * 議員のページへのリンクは、いま公開している名簿にいる議員だけにする（いなければ 404 になるため）。
 * 公開している質問の要約（#38）があれば、発言者に付けて渡す。
 */

export type QuestionNoticeSessionInfo = { slug: string; name: string };

/** 出典のページと、その最終確認日（県議会のページがこの内容のままだと最後に確かめた日。日本時間）。 */
export type QuestionNoticeSource = {
  url: string;
  lastConfirmedOn: string | null;
};

/** 公開ページの発言者。公開している質問の要約があれば summary に入る。 */
export type PublicQuestionNoticeItem = QuestionNoticeItem & {
  summary: PublicQuestionSummary | null;
};

export type QuestionNoticeListPageData = {
  session: QuestionNoticeSessionInfo;
  days: QuestionNoticeDay<PublicQuestionNoticeItem>[];
  /** 質問の要約を公開している発言者の数。 */
  summaryCount: number;
  speakerCount: number;
  source: QuestionNoticeSource;
};

function toSessionInfo(session: {
  kind: AssemblySession["kind"];
  year: number;
  month: number;
}): QuestionNoticeSessionInfo {
  return {
    slug: formatAssemblySessionSlug(session),
    name: formatAssemblySessionName(session),
  };
}

/** いま公開している名簿にいる議員の slug。名簿を公開していなければ空。 */
async function loadCurrentMemberSlugs(db: Database): Promise<Set<string>> {
  const roster = await loadPublishedRoster(db);
  return new Set(roster?.content.members.map((member) => member.slug) ?? []);
}

function toItem(
  notice: QuestionNoticeRow,
  memberSlugs: Set<string>,
  summary: PublicQuestionSummary | null
): PublicQuestionNoticeItem {
  return {
    kind: notice.kind,
    speakingOn: notice.speakingOn,
    speakingOrder: notice.speakingOrder,
    speakerName: notice.speakerName,
    speakerKana: notice.speakerKana,
    factionLabel: notice.factionLabel,
    memberSlug:
      notice.memberSlug && memberSlugs.has(notice.memberSlug)
        ? notice.memberSlug
        : null,
    topics: notice.topics.map((topic) => topic.title),
    summary,
  };
}

/** 会期の発言通告のページ。会期がないか、公開している版がなければ null（404 にする）。 */
export async function loadQuestionNoticeListPage(
  db: Database,
  sessionSlug: string
): Promise<QuestionNoticeListPageData | null> {
  const term = parseAssemblySessionSlug(sessionSlug);
  const session = term ? await findAssemblySessionByTerm(db, term) : null;
  if (!session) {
    return null;
  }
  const published = await findPublishedQuestionNotices(db, session.id);
  if (!published || published.notices.length === 0) {
    return null;
  }
  const [memberSlugs, summaries] = await Promise.all([
    loadCurrentMemberSlugs(db),
    loadPublishedSummariesForSession(db, session.id, published.notices),
  ]);
  return {
    session: toSessionInfo(session),
    days: groupQuestionNoticesByDay(
      published.notices.map((notice) =>
        toItem(
          notice,
          memberSlugs,
          summaries.get(questionSummaryKey(notice)) ?? null
        )
      )
    ),
    summaryCount: summaries.size,
    speakerCount: published.notices.length,
    source: {
      url: published.snapshot.sourceUrl,
      lastConfirmedOn: isoTimestampToJapanDate(
        published.snapshot.lastConfirmedAt
      ),
    },
  };
}

export type MemberQuestionNotice = {
  session: QuestionNoticeSessionInfo;
  kind: QuestionNoticeItem["kind"];
  speakingOn: string;
  speakingOrder: number;
  topics: string[];
  /** 公開している質問の要約。なければ null。 */
  summary: PublicQuestionSummary | null;
};

/**
 * 議員のページの「発言通告」。公開している版で、その議員に結びつけた通告（新しい会期から）。
 * 公開している質問の要約があれば付ける。
 */
export async function loadMemberQuestionNotices(
  db: Database,
  memberSlug: string
): Promise<MemberQuestionNotice[]> {
  const rows = await findPublishedQuestionNoticesForMember(db, memberSlug);
  const summaries = await loadPublishedSummariesForMemberNotices(
    db,
    rows.map((row) => ({ ...row, sessionId: row.session.id }))
  );
  return rows.map((row) => ({
    session: toSessionInfo(row.session),
    kind: row.kind,
    speakingOn: row.speakingOn,
    speakingOrder: row.speakingOrder,
    topics: row.topics.map((topic) => topic.title),
    summary:
      summaries.get(memberSummaryKey({ ...row, sessionId: row.session.id })) ??
      null,
  }));
}
