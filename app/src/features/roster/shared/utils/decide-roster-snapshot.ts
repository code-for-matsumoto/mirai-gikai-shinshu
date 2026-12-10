import type { RosterSnapshotStatus } from "../types/roster-values.ts";

type SnapshotSummary = {
  id: number;
  status: RosterSnapshotStatus;
  contentHash: string;
  publishedAt: string | null;
};

/**
 * 取り込みで読んだ名簿を、どう扱うか。
 * - unchanged: いま公開している版と同じ。その版を「確かめた」ことにする
 * - draft_unchanged: 判断待ちの下書きと同じ。その下書きを「確かめた」ことにする
 * - discarded_before: 管理者が「公開しない」とした版と同じ。下書きを作らない
 * - create: 新しい下書きを作る
 * どの場合も、判断待ちの下書きが読んだ名簿と違えば、その下書きは古いので消す（staleDraftId）。
 * 公開している版は、取り込みで書き換えない。
 */
export type RosterSnapshotDecision =
  | { action: "unchanged"; snapshotId: number; staleDraftId: number | null }
  | { action: "draft_unchanged"; snapshotId: number; staleDraftId: null }
  | {
      action: "discarded_before";
      snapshotId: number;
      staleDraftId: number | null;
    }
  | { action: "create"; staleDraftId: number | null };

export function decideRosterSnapshot(
  contentHash: string,
  snapshots: SnapshotSummary[]
): RosterSnapshotDecision {
  const draft = snapshots.find((snapshot) => snapshot.status === "draft");
  const published = snapshots
    .filter((snapshot) => snapshot.status === "published")
    .sort((a, b) =>
      (b.publishedAt ?? "") === (a.publishedAt ?? "")
        ? b.id - a.id
        : (b.publishedAt ?? "") > (a.publishedAt ?? "")
          ? 1
          : -1
    )[0];
  if (draft && draft.contentHash === contentHash) {
    return {
      action: "draft_unchanged",
      snapshotId: draft.id,
      staleDraftId: null,
    };
  }
  const staleDraftId = draft?.id ?? null;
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
