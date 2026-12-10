import { loadPublishedRoster } from "#src/features/roster/server/services/public-roster-pages.ts";
import type { RosterContent } from "#src/features/roster/shared/types/roster-content.ts";
import type { Database } from "#src/lib/database.ts";
import type { QuestionNoticeEntry } from "../../shared/types/question-notice-content.ts";
import {
  decideQuestionNoticeSnapshot,
  hashQuestionNotices,
} from "../../shared/utils/decide-question-notice-snapshot.ts";
import {
  createSpeakerResolver,
  type RosterMemberForLink,
  type SpeakerLink,
  speakerKey,
} from "../../shared/utils/speaker-links.ts";
import {
  createDraftQuestionNoticeSnapshot,
  deleteDraftQuestionNoticeSnapshot,
  findPendingQuestionNotices,
  findQuestionNoticeSnapshotsBySession,
  findSpeakerDecisions,
  touchQuestionNoticeSnapshot,
  updateDraftSpeakerLink,
} from "../repositories/question-notice-repository.ts";

/** 名簿の議員を、発言者の結びつけに使う形にする。 */
export function toRosterMembersForLink(
  content: RosterContent | null
): RosterMemberForLink[] {
  return (content?.members ?? []).map((member) => ({
    identityKey: member.identityKey,
    slug: member.slug,
    name: member.givenName
      ? `${member.familyName} ${member.givenName}`
      : member.familyName,
    kana: member.givenNameKana
      ? `${member.familyNameKana} ${member.givenNameKana}`
      : member.familyNameKana,
  }));
}

/** いま公開している名簿と、前に管理者が決めたことから、発言者の結びつけ方を決める関数を作る。 */
async function loadSpeakerResolver(
  db: Database,
  keys: string[]
): Promise<(key: string) => SpeakerLink> {
  const [roster, decisions] = await Promise.all([
    loadPublishedRoster(db),
    findSpeakerDecisions(db, keys),
  ]);
  return createSpeakerResolver({
    rosterMembers: toRosterMembersForLink(roster?.content ?? null),
    decisions,
  });
}

/**
 * 下書きの版の、確認待ちの発言者を、いまの名簿と決めごとで結びつけ直す
 * （下書きを作ったあとに名簿を公開したときや、ほかの会期で同じ表記を決めたとき）。
 * 結びつけた発言者の数を返す。
 */
export async function relinkPendingSpeakers(
  db: Database,
  snapshotId: number
): Promise<number> {
  const pending = await findPendingQuestionNotices(db, snapshotId);
  if (pending.length === 0) {
    return 0;
  }
  const keys = [...new Set(pending.map((notice) => notice.speakerKey))];
  const resolve = await loadSpeakerResolver(db, keys);
  let linked = 0;
  for (const key of keys) {
    const link = resolve(key);
    if (link.memberLink !== "pending") {
      linked += await updateDraftSpeakerLink(db, {
        snapshotId,
        speakerKey: key,
        link,
      });
    }
  }
  return linked;
}

export type QuestionNoticeSaveResult = {
  action: "created" | "draft_unchanged" | "unchanged" | "discarded_before";
  /** 作った・確かめた版。 */
  snapshotId: number;
  /** 読んだ発言者の数。 */
  speakers: number;
  /** 作った・確かめた下書きの、確認待ちの発言者の数（公開している版では 0）。 */
  pendingSpeakers: number;
};

/**
 * 取り込みで読んだ発言通告を、会期の版にする（下書きを作る・確かめた日時を記録する）。
 * 公開している版は書き換えない。名簿にない表記の発言者は、確認待ちとして下書きに残す。
 */
export async function saveQuestionNoticeImport(
  db: Database,
  input: {
    sessionId: number;
    sourceUrl: string;
    entries: QuestionNoticeEntry[];
  }
): Promise<QuestionNoticeSaveResult> {
  const contentHash = await hashQuestionNotices(input.entries);
  const snapshots = await findQuestionNoticeSnapshotsBySession(
    db,
    input.sessionId
  );
  const decision = decideQuestionNoticeSnapshot(contentHash, snapshots);
  const speakers = input.entries.length;

  if (decision.action === "draft_unchanged") {
    await touchQuestionNoticeSnapshot(db, decision.snapshotId);
    await relinkPendingSpeakers(db, decision.snapshotId);
    const pending = await findPendingQuestionNotices(db, decision.snapshotId);
    return {
      action: "draft_unchanged",
      snapshotId: decision.snapshotId,
      speakers,
      pendingSpeakers: pending.length,
    };
  }
  if (decision.action !== "create") {
    if (decision.staleDraftId !== null) {
      await deleteDraftQuestionNoticeSnapshot(db, decision.staleDraftId);
    }
    if (decision.action === "unchanged") {
      await touchQuestionNoticeSnapshot(db, decision.snapshotId);
    }
    return {
      action: decision.action,
      snapshotId: decision.snapshotId,
      speakers,
      pendingSpeakers: 0,
    };
  }

  // 前の下書きで管理者が決めたことも使うので、下書きを消す前に読む。
  const keyed = input.entries.map((entry) => ({
    ...entry,
    speakerKey: speakerKey(entry.speakerName, entry.speakerKana),
  }));
  const resolve = await loadSpeakerResolver(
    db,
    keyed.map((entry) => entry.speakerKey)
  );
  const notices = keyed.map((entry) => ({
    ...entry,
    ...resolve(entry.speakerKey),
  }));
  if (decision.staleDraftId !== null) {
    await deleteDraftQuestionNoticeSnapshot(db, decision.staleDraftId);
  }
  const snapshot = await createDraftQuestionNoticeSnapshot(db, {
    sessionId: input.sessionId,
    sourceUrl: input.sourceUrl,
    contentHash,
    notices,
  });
  return {
    action: "created",
    snapshotId: snapshot.id,
    speakers,
    pendingSpeakers: notices.filter((notice) => notice.memberLink === "pending")
      .length,
  };
}
