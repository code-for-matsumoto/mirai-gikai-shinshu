import type { SqliteSeedContext } from "void/seed";
import { and, eq } from "void/db";
import {
  createDraftQuestionNoticeSnapshot,
  type ResolvedQuestionNotice,
} from "#src/features/question-notices/server/repositories/question-notice-repository.ts";
import type { QuestionNoticeEntry } from "#src/features/question-notices/shared/types/question-notice-content.ts";
import { hashQuestionNotices } from "#src/features/question-notices/shared/utils/decide-question-notice-snapshot.ts";
import {
  createSpeakerResolver,
  speakerKey,
} from "#src/features/question-notices/shared/utils/speaker-links.ts";
import { toRosterMembersForLink } from "#src/features/question-notices/server/services/save-question-notice-import.ts";
import type { Database } from "#src/lib/database.ts";
import { assemblySessions, questionNoticeSnapshots } from "../schema.ts";
import { buildSampleRosterContent } from "./sample-roster.ts";

/**
 * ローカルで発言通告の公開ページと管理画面を確かめるための、架空の発言通告。
 *
 * 発言者は、架空の名簿（db/seed/sample-roster.ts）の議員。質問の項目も作ったもの
 * （県議会サイトの発言通告を写していない）。出典の URL も架空のもの。
 * 会期は、db/seed/sample-bills.ts が入れた令和8年11月定例会を使う。
 * 実際の発言通告は、管理画面の「取り込み」で、会期を指定して読めば取り込める。
 */

const SAMPLE_SOURCE = "https://example.com/sample/questions.html";

/** 架空の名簿の議員の、令和8年11月定例会の通告。 */
const SAMPLE_ENTRIES: QuestionNoticeEntry[] = [
  {
    kind: "representative",
    speakingOn: "2026-12-01",
    speakingOrder: 1,
    speakerName: "見本 太郎",
    speakerKana: "みほん たろう",
    factionLabel: "見本会",
    topics: [
      "見本の項目：県の財政の見通しについて",
      "見本の項目：防災について",
    ],
  },
  {
    kind: "representative",
    speakingOn: "2026-12-01",
    speakingOrder: 2,
    speakerName: "例山 花子",
    speakerKana: "れいやま はなこ",
    factionLabel: "例示ク",
    topics: ["見本の項目：子育ての支援について"],
  },
  {
    kind: "general",
    speakingOn: "2026-12-03",
    speakingOrder: 1,
    speakerName: "試田 一郎",
    speakerKana: "ためしだ いちろう",
    factionLabel: "見本会",
    topics: [
      "見本の項目：森林の整備について",
      "見本の項目：中山間地の交通について",
    ],
  },
  {
    kind: "general",
    speakingOn: "2026-12-03",
    speakingOrder: 2,
    speakerName: "仮野 みどり",
    speakerKana: "かりの みどり",
    factionLabel: "例示ク",
    topics: ["見本の項目：観光の振興について"],
  },
  {
    kind: "general",
    speakingOn: "2026-12-04",
    speakingOrder: 3,
    speakerName: "架空 次郎",
    speakerKana: "かくう じろう",
    factionLabel: "無所属",
    topics: ["見本の項目：医療の体制について"],
  },
];

type SeedDatabase = SqliteSeedContext<Record<string, unknown>>["db"];

/**
 * 初期データの DB（ローカルの SQLite）を、repository の関数に渡せる形にする。
 * 版を作る関数は insert・delete だけを使う（D1 にしかない batch は使わない）。
 */
function asDatabase(db: SeedDatabase): Database {
  return db as unknown as Database;
}

/** 架空の名簿で、発言者を議員に結びつける（名簿にいなければ確認待ち）。 */
function resolveWithSampleRoster(
  entries: QuestionNoticeEntry[]
): ResolvedQuestionNotice[] {
  const resolve = createSpeakerResolver({
    rosterMembers: toRosterMembersForLink(buildSampleRosterContent()),
    decisions: [],
  });
  return entries.map((entry) => {
    const key = speakerKey(entry.speakerName, entry.speakerKana);
    return { ...entry, speakerKey: key, ...resolve(key) };
  });
}

/** 会期の下書きの版を作る。publish なら、そのまま公開する。 */
export async function seedQuestionNoticeSnapshot<
  TSchema extends Record<string, unknown>,
>(
  seedDb: SqliteSeedContext<TSchema>["db"],
  input: {
    sessionId: number;
    sourceUrl: string;
    entries: QuestionNoticeEntry[];
    publish: boolean;
  }
): Promise<number> {
  const db = asDatabase(seedDb as SeedDatabase);
  const snapshot = await createDraftQuestionNoticeSnapshot(db, {
    sessionId: input.sessionId,
    sourceUrl: input.sourceUrl,
    contentHash: await hashQuestionNotices(input.entries),
    notices: resolveWithSampleRoster(input.entries),
  });
  if (input.publish) {
    await db
      .update(questionNoticeSnapshots)
      .set({ status: "published", publishedAt: snapshot.createdAt })
      .where(eq(questionNoticeSnapshots.id, snapshot.id));
  }
  return snapshot.id;
}

/** 令和8年11月定例会の、架空の発言通告を公開する。 */
export async function seedSampleQuestionNotices<
  TSchema extends Record<string, unknown>,
>(seedDb: SqliteSeedContext<TSchema>["db"]): Promise<void> {
  const db = asDatabase(seedDb as SeedDatabase);
  const [session] = await db
    .select({ id: assemblySessions.id })
    .from(assemblySessions)
    .where(
      and(
        eq(assemblySessions.kind, "regular"),
        eq(assemblySessions.year, 2026),
        eq(assemblySessions.month, 11)
      )
    )
    .limit(1);
  if (!session) {
    throw new Error("令和8年11月定例会の初期データがない");
  }
  await seedQuestionNoticeSnapshot(seedDb, {
    sessionId: session.id,
    sourceUrl: SAMPLE_SOURCE,
    entries: SAMPLE_ENTRIES,
    publish: true,
  });
}
