import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  discardDraftRoster,
  loadAdminRoster,
  publishDraftRoster,
} from "#src/features/roster/server/services/admin-roster.ts";
import { toRosterSourceView } from "#src/features/roster/server/services/public-roster-pages.ts";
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

export const actions = {
  // 下書きの版を公開する。
  publish: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const result = await publishDraftRoster(db, body.snapshotId);
      if (!result.ok) {
        return redirectWithNotice(c, "/admin/roster", { kind: "not_found" });
      }
      await purgeCache({ paths: result.purgePaths });
      return redirectWithNotice(c, "/admin/roster", {
        kind: "roster_published",
      });
    }
  ),

  // 下書きの版を「公開しない」にする。
  discard: defineHandler.withValidator({ body: snapshotSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const discarded = await discardDraftRoster(db, body.snapshotId);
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
