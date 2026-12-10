import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import type { Database } from "#src/lib/database.ts";
import {
  type PublicQuestionSummary,
  questionSummaryKey,
  toPublicQuestionSummary,
} from "../../shared/utils/question-summary-views.ts";
import {
  findPublishedQuestionSummaries,
  findPublishedQuestionSummariesForSpeakers,
} from "../repositories/question-summary-repository.ts";

/*
 * 公開ページ（会期の発言通告のページ・議員のページ）に出す、公開している要約。
 * 公開している要約の、公開した版だけを読む。いま公開している発言通告の発言者に付けて出す
 * （通告の版から外れた発言者の要約は出さない）。
 */

type NoticeForSummary = {
  kind: QuestionKind;
  speakerKey: string;
  topics: { title: string }[];
};

/**
 * 会期の発言通告の発言者ごとの、公開している要約。鍵は questionSummaryKey（種類と発言者の鍵）。
 * 要約のない発言者は入らない。
 */
export async function loadPublishedSummariesForSession(
  db: Database,
  sessionId: number,
  notices: NoticeForSummary[]
): Promise<Map<string, PublicQuestionSummary>> {
  const published = await findPublishedQuestionSummaries(db, sessionId);
  const byKey = new Map(published.map((row) => [questionSummaryKey(row), row]));
  const result = new Map<string, PublicQuestionSummary>();
  for (const notice of notices) {
    const key = questionSummaryKey(notice);
    const row = byKey.get(key);
    if (row) {
      result.set(
        key,
        toPublicQuestionSummary(
          row,
          notice.topics.map((topic) => topic.title)
        )
      );
    }
  }
  return result;
}

/** 議員のページの通告（会期ごと）の、公開している要約の鍵（`会期の id:種類:発言者の鍵`）。 */
export function memberSummaryKey(input: {
  sessionId: number;
  kind: string;
  speakerKey: string;
}): string {
  return `${input.sessionId}:${questionSummaryKey(input)}`;
}

/** 議員のページの通告ごとの、公開している要約。鍵は memberSummaryKey。 */
export async function loadPublishedSummariesForMemberNotices(
  db: Database,
  notices: (NoticeForSummary & { sessionId: number })[]
): Promise<Map<string, PublicQuestionSummary>> {
  const published = await findPublishedQuestionSummariesForSpeakers(db, {
    sessionIds: notices.map((notice) => notice.sessionId),
    speakerKeys: notices.map((notice) => notice.speakerKey),
  });
  const byKey = new Map(published.map((row) => [memberSummaryKey(row), row]));
  const result = new Map<string, PublicQuestionSummary>();
  for (const notice of notices) {
    const key = memberSummaryKey(notice);
    const row = byKey.get(key);
    if (row) {
      result.set(
        key,
        toPublicQuestionSummary(
          row,
          notice.topics.map((topic) => topic.title)
        )
      );
    }
  }
  return result;
}
