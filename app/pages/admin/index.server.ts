import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { findSessionOverviews } from "#src/features/assembly-sessions/server/services/session-overviews.ts";
import { findRecentImportRuns } from "#src/features/assembly-site/server/repositories/import-run-repository.ts";
import { loadImportHealth } from "#src/features/assembly-site/server/services/import-health.ts";
import { reconcileImportRuns } from "#src/features/assembly-site/server/services/import-runs.ts";
import { toImportRunView } from "#src/features/assembly-site/shared/utils/import-views.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import FetchAssemblySite from "../../workflows/fetch-assembly-site.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

/** トップに出す会期の数（新しい順）。 */
const RECENT_SESSIONS = 3;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  await reconcileImportRuns(
    db,
    async (id) => (await FetchAssemblySite.get(id)).status(),
    now
  );
  const [shell, sessions, [latestRun], importHealth] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findSessionOverviews(db),
    findRecentImportRuns(db, 1),
    loadImportHealth(db, now),
  ]);
  return {
    shell,
    drafts: sessions.reduce((sum, session) => sum + session.drafts, 0),
    recentSessions: sessions.slice(0, RECENT_SESSIONS),
    sessionCount: sessions.length,
    latestRun: latestRun ? toImportRunView(latestRun, now) : null,
    importHealth,
    now: now.toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
