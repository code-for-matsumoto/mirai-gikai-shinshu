import { stableStringify } from "#src/features/roster/shared/utils/roster-content-hash.ts";
import type { QuestionNoticeEntry } from "../types/question-notice-content.ts";
import type { QuestionNoticeSnapshotStatus } from "../types/question-notice-values.ts";

/**
 * 版の中身（県議会のページから読んだ発言者と質問の項目）のハッシュ（SHA-256 の16進）。
 * 同じ内容の版を作り直さないために使う。議員の結びつけ（管理者が決めること）は入れない。
 */
export async function hashQuestionNotices(
  entries: QuestionNoticeEntry[]
): Promise<string> {
  const bytes = new TextEncoder().encode(stableStringify(entries));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

type SnapshotSummary = {
  id: number;
  status: QuestionNoticeSnapshotStatus;
  contentHash: string;
};

/**
 * 取り込みで読んだ発言通告を、どう扱うか（1つの会期の版だけを渡す）。
 * - draft_unchanged: 判断待ちの下書きと同じ。その下書きを「確かめた」ことにする
 * - unchanged: いま公開している版と同じ。その版を「確かめた」ことにする
 * - discarded_before: 管理者が「公開しない」とした版と同じ。下書きを作らない
 * - create: 新しい下書きを作る
 * 判断待ちの下書きが読んだ内容と違えば、その下書きは古いので消す（staleDraftId）。
 * 公開している版は、取り込みで書き換えない。非公開に戻した版（withdrawn）と同じ内容なら、
 * 下書きを作る（もう一度公開するかを、管理者が決められるように）。
 */
export type QuestionNoticeSnapshotDecision =
  | { action: "draft_unchanged"; snapshotId: number; staleDraftId: null }
  | { action: "unchanged"; snapshotId: number; staleDraftId: number | null }
  | {
      action: "discarded_before";
      snapshotId: number;
      staleDraftId: number | null;
    }
  | { action: "create"; staleDraftId: number | null };

export function decideQuestionNoticeSnapshot(
  contentHash: string,
  snapshots: SnapshotSummary[]
): QuestionNoticeSnapshotDecision {
  const draft = snapshots.find((snapshot) => snapshot.status === "draft");
  if (draft && draft.contentHash === contentHash) {
    return {
      action: "draft_unchanged",
      snapshotId: draft.id,
      staleDraftId: null,
    };
  }
  const staleDraftId = draft?.id ?? null;
  const published = snapshots.find(
    (snapshot) => snapshot.status === "published"
  );
  if (published && published.contentHash === contentHash) {
    return { action: "unchanged", snapshotId: published.id, staleDraftId };
  }
  const discarded = snapshots.find(
    (snapshot) =>
      snapshot.status === "discarded" && snapshot.contentHash === contentHash
  );
  if (discarded) {
    return {
      action: "discarded_before",
      snapshotId: discarded.id,
      staleDraftId,
    };
  }
  return { action: "create", staleDraftId };
}
