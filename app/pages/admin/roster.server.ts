import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findRosterSnapshotById } from "#src/features/roster/server/repositories/roster-repository.ts";
import {
  discardDraftRoster,
  loadAdminRoster,
  publishDraftRoster,
} from "#src/features/roster/server/services/admin-roster.ts";
import { toRosterSourceView } from "#src/features/roster/server/services/public-roster-pages.ts";
import { rosterAuditEntry } from "#src/features/roster/shared/utils/roster-audit-entries.ts";
import { ROSTER_SNAPSHOT_STATUS_LABELS } from "#src/features/roster/shared/utils/roster-labels.ts";
import {
  toCommitteeGroups,
  toDistrictViews,
  toFactionViews,
} from "#src/features/roster/shared/utils/roster-views.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, roster] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    loadAdminRoster(db),
  ]);
  const { draft, current } = roster;
  return {
    shell,
    draft: draft
      ? {
          id: draft.snapshot.id,
          createdAt: draft.snapshot.createdAt,
          sources: toRosterSourceView(draft.snapshot),
          warnings: draft.snapshot.warnings,
          diff: draft.diff,
          factions: toFactionViews(draft.content),
          districts: toDistrictViews(draft.content),
          committees: toCommitteeGroups(draft.content),
        }
      : null,
    current: current
      ? {
          publishedAt: current.snapshot.publishedAt,
          sources: toRosterSourceView(current.snapshot),
          counts: {
            factions: current.content.factions.length,
            districts: current.content.districts.length,
            members: current.content.members.length,
            committees: current.content.committees.length,
          },
        }
      : null,
    snapshots: roster.snapshots.map((snapshot) => ({
      id: snapshot.id,
      status: snapshot.status,
      statusLabel: ROSTER_SNAPSHOT_STATUS_LABELS[snapshot.status],
      factionAsOf: snapshot.factionAsOf,
      createdAt: snapshot.createdAt,
      publishedAt: snapshot.publishedAt,
      lastConfirmedAt: snapshot.lastConfirmedAt,
      warnings: snapshot.warnings.length,
    })),
    now: new Date().toISOString(),
  };
});

const snapshotSchema = z.object({
  snapshotId: z.coerce.number().int().positive(),
});

/** 名簿の版の公開・「公開しない」を、操作の記録に残す（状態が変わったときだけ呼ぶ）。 */
async function recordRosterAudit(
  admin: { id: string; name: string },
  snapshotId: number,
  action: "roster_published" | "roster_discarded"
): Promise<void> {
  const snapshot = await findRosterSnapshotById(db, snapshotId);
  if (snapshot) {
    await recordAuditLog(db, rosterAuditEntry(admin, snapshot, action));
  }
}

export const actions = {
  // 下書きの版を公開する。
  publish: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await publishDraftRoster(db, body.snapshotId);
      if (!result.ok) {
        return redirectWithNotice(c, "/admin/roster", { kind: "not_found" });
      }
      await recordRosterAudit(admin, body.snapshotId, "roster_published");
      await purgeCache({ paths: result.purgePaths });
      return redirectWithNotice(c, "/admin/roster", {
        kind: "roster_published",
      });
    }
  ),

  // 下書きの版を「公開しない」にする。
  discard: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const discarded = await discardDraftRoster(db, body.snapshotId);
      if (discarded) {
        await recordRosterAudit(admin, body.snapshotId, "roster_discarded");
      }
      return redirectWithNotice(c, "/admin/roster", {
        kind: discarded ? "roster_discarded" : "not_found",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "名簿 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
