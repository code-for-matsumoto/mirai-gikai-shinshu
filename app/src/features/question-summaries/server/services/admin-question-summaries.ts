import type { RouteUrl } from "void/routes";
import {
  type AssemblySession,
  findAssemblySessionById,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  findPublishedQuestionNotices,
  type QuestionNoticeRow,
} from "#src/features/question-notices/server/repositories/question-notice-repository.ts";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import {
  getPublicQuestionNoticeListPath,
  getPublicQuestionNoticePaths,
} from "#src/features/question-notices/shared/utils/public-question-notice-paths.ts";
import type { Database } from "#src/lib/database.ts";
import { questionSummaryKey } from "../../shared/utils/question-summary-views.ts";
import {
  ensureQuestionSummary,
  findQuestionSummariesForAdmin,
  findQuestionSummaryById,
  type QuestionSummary,
} from "../repositories/question-summary-repository.ts";

/*
 * 管理画面の、質問の要約まわりの読み出しと、公開ページのキャッシュを消すパスを決める。
 * 要約は、いま公開している発言通告の版の発言者に付ける（通告の行は版ごとに作り直されるので、
 * 会期・種類・発言者の鍵で突き合わせる）。
 */

/** いま公開している発言通告の版の中の、要約と同じ発言者の通告。なければ null。 */
export async function findPublishedNoticeForSummary(
  db: Database,
  summary: { sessionId: number; kind: QuestionKind; speakerKey: string }
): Promise<QuestionNoticeRow | null> {
  const published = await findPublishedQuestionNotices(db, summary.sessionId);
  return (
    published?.notices.find(
      (notice) =>
        notice.kind === summary.kind && notice.speakerKey === summary.speakerKey
    ) ?? null
  );
}

export type AdminQuestionSummaryData = {
  summary: QuestionSummary;
  session: AssemblySession;
  /** いま公開している発言通告の、この発言者の通告。通告の版から外れていれば null。 */
  notice: QuestionNoticeRow | null;
};

/** 要約の編集の画面のデータ。要約か会期がなければ null。 */
export async function loadAdminQuestionSummary(
  db: Database,
  id: number
): Promise<AdminQuestionSummaryData | null> {
  const summary = await findQuestionSummaryById(db, id);
  if (!summary) {
    return null;
  }
  const session = await findAssemblySessionById(db, summary.sessionId);
  if (!session) {
    return null;
  }
  return {
    summary,
    session,
    notice: await findPublishedNoticeForSummary(db, summary),
  };
}

/**
 * 要約を公開・非公開・更新したときに、キャッシュを消す公開ページのパス。
 * 要約を出すのは、会期の発言通告のページと、議員のページ（いま公開している通告で結びつけた議員）。
 * 通告を公開していなければ、要約はどこにも出ていないので、発言通告のページだけを消す。
 */
export function getQuestionSummaryPurgePaths(
  session: AssemblySession,
  notice: QuestionNoticeRow | null
): RouteUrl[] {
  return notice
    ? getPublicQuestionNoticePaths(session, [notice.memberSlug])
    : [getPublicQuestionNoticeListPath(session)];
}

/** 会期の発言通告の画面に出す、発言者ごとの要約の状態。 */
export type SpeakerSummaryStatus = {
  kind: QuestionKind;
  speakerKey: string;
  speakerName: string;
  speakingOn: string;
  speakingOrder: number;
  summary: {
    id: number;
    publishStatus: QuestionSummary["publishStatus"];
    itemCount: number;
    updatedAt: string;
  } | null;
};

/**
 * 会期の、いま公開している発言通告の発言者と、それぞれの要約の状態（通告の順）。
 * 通告を公開していなければ空。通告の版から外れた発言者の要約は、orphans に返す。
 */
export async function loadSessionSummaryStatuses(
  db: Database,
  sessionId: number
): Promise<{
  speakers: SpeakerSummaryStatus[];
  orphans: QuestionSummary[];
}> {
  const [published, summaries] = await Promise.all([
    findPublishedQuestionNotices(db, sessionId),
    findQuestionSummariesForAdmin(db, sessionId),
  ]);
  const byKey = new Map(
    summaries.map((summary) => [questionSummaryKey(summary), summary])
  );
  const notices = published?.notices ?? [];
  const speakers = notices.map((notice): SpeakerSummaryStatus => {
    const summary = byKey.get(questionSummaryKey(notice));
    return {
      kind: notice.kind,
      speakerKey: notice.speakerKey,
      speakerName: notice.speakerName,
      speakingOn: notice.speakingOn,
      speakingOrder: notice.speakingOrder,
      summary: summary
        ? {
            id: summary.id,
            publishStatus: summary.publishStatus,
            itemCount: summary.items.length,
            updatedAt: summary.updatedAt,
          }
        : null,
    };
  });
  const noticeKeys = new Set(notices.map(questionSummaryKey));
  return {
    speakers,
    orphans: summaries.filter(
      (summary) => !noticeKeys.has(questionSummaryKey(summary))
    ),
  };
}

/**
 * 発言者の要約の画面を開く（なければ空の下書きを作る）。
 * いま公開している発言通告の版に、その発言者がいなければ作らずに null を返す。
 */
export async function openQuestionSummary(
  db: Database,
  input: { sessionId: number; kind: QuestionKind; speakerKey: string }
): Promise<QuestionSummary | null> {
  const notice = await findPublishedNoticeForSummary(db, input);
  if (!notice) {
    return null;
  }
  return ensureQuestionSummary(db, {
    ...input,
    speakerName: notice.speakerName,
  });
}
