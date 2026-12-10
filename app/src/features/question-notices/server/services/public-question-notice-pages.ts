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
 */

export type QuestionNoticeSessionInfo = { slug: string; name: string };

/** 出典のページと、その最終確認日（県議会のページがこの内容のままだと最後に確かめた日。日本時間）。 */
export type QuestionNoticeSource = {
  url: string;
  lastConfirmedOn: string | null;
};

export type QuestionNoticeListPageData = {
  session: QuestionNoticeSessionInfo;
  days: QuestionNoticeDay<QuestionNoticeItem>[];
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
  memberSlugs: Set<string>
): QuestionNoticeItem {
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
  const memberSlugs = await loadCurrentMemberSlugs(db);
  return {
    session: toSessionInfo(session),
    days: groupQuestionNoticesByDay(
      published.notices.map((notice) => toItem(notice, memberSlugs))
    ),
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
};

/** 議員のページの「発言通告」。公開している版で、その議員に結びつけた通告（新しい会期から）。 */
export async function loadMemberQuestionNotices(
  db: Database,
  memberSlug: string
): Promise<MemberQuestionNotice[]> {
  const rows = await findPublishedQuestionNoticesForMember(db, memberSlug);
  return rows.map((row) => ({
    session: toSessionInfo(row.session),
    kind: row.kind,
    speakingOn: row.speakingOn,
    speakingOrder: row.speakingOrder,
    topics: row.topics.map((topic) => topic.title),
  }));
}
