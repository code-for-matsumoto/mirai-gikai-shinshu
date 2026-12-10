import type { RouteUrl } from "void/routes";
import type { Database } from "#src/lib/database.ts";
import type { RosterContent } from "../../shared/types/roster-content.ts";
import {
  diffRoster,
  type RosterDiffSection,
} from "../../shared/utils/diff-roster.ts";
import { getPublicRosterPaths } from "../../shared/utils/public-roster-paths.ts";
import {
  findCurrentPublishedRosterSnapshot,
  findDraftRosterSnapshot,
  findRosterSnapshotById,
  findRosterSnapshots,
  loadRosterContent,
  type RosterSnapshot,
  resolveDraftRosterSnapshot,
} from "../repositories/roster-repository.ts";

export type AdminRosterData = {
  draft: {
    snapshot: RosterSnapshot;
    content: RosterContent;
    diff: RosterDiffSection[];
  } | null;
  current: { snapshot: RosterSnapshot; content: RosterContent } | null;
  snapshots: RosterSnapshot[];
};

/** 管理画面の「名簿」に出すもの。下書きは、いま公開している版との違いを添える。 */
export async function loadAdminRoster(db: Database): Promise<AdminRosterData> {
  const [draftSnapshot, currentSnapshot, snapshots] = await Promise.all([
    findDraftRosterSnapshot(db),
    findCurrentPublishedRosterSnapshot(db),
    findRosterSnapshots(db, 10),
  ]);
  const current = currentSnapshot
    ? {
        snapshot: currentSnapshot,
        content: await loadRosterContent(db, currentSnapshot),
      }
    : null;
  let draft: AdminRosterData["draft"] = null;
  if (draftSnapshot) {
    const content = await loadRosterContent(db, draftSnapshot);
    draft = {
      snapshot: draftSnapshot,
      content,
      diff: diffRoster(current?.content ?? null, content),
    };
  }
  return { draft, current, snapshots };
}

export type ResolveRosterResult =
  | { ok: true; purgePaths: RouteUrl[] }
  | { ok: false; reason: "not_found" };

/**
 * 下書きの版を公開する。公開ページのキャッシュを消す URL（一覧と、前の版と新しい版の
 * 議員のページ）を返す。下書きでなくなっていれば（ほかの人が先に操作した）not_found。
 */
export async function publishDraftRoster(
  db: Database,
  snapshotId: number
): Promise<ResolveRosterResult> {
  const snapshot = await findRosterSnapshotById(db, snapshotId);
  if (!snapshot || snapshot.status !== "draft") {
    return { ok: false, reason: "not_found" };
  }
  const previous = await findCurrentPublishedRosterSnapshot(db);
  const [draftContent, previousContent] = await Promise.all([
    loadRosterContent(db, snapshot),
    previous ? loadRosterContent(db, previous) : null,
  ]);
  if (!(await resolveDraftRosterSnapshot(db, snapshotId, "published"))) {
    return { ok: false, reason: "not_found" };
  }
  return {
    ok: true,
    purgePaths: getPublicRosterPaths([
      ...draftContent.members.map((member) => member.slug),
      ...(previousContent?.members.map((member) => member.slug) ?? []),
    ]),
  };
}

/** 下書きの版を「公開しない」にする。公開ページは変わらない。 */
export async function discardDraftRoster(
  db: Database,
  snapshotId: number
): Promise<boolean> {
  return resolveDraftRosterSnapshot(db, snapshotId, "discarded");
}
