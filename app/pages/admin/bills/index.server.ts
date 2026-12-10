import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { findAssemblySessions } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { findPendingCandidatesForAdmin } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { recordAuditLogs } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findBillPathSources,
  findBillsForAdmin,
  publishBills,
  publishDraftBillsInSession,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import {
  billListQuerySchema,
  toBillListQuery,
} from "#src/features/bills/shared/utils/bill-list-query.ts";
import { billPublishAuditEntries } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import { toBillListItem } from "#src/features/bills/shared/utils/bill-list-items.ts";
import { billPublishFormSchema } from "#src/features/bills/shared/utils/bill-publish-form.ts";
import { getPublicPathsForBills } from "#src/features/bills/shared/utils/public-bill-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const filter = billListQuerySchema.parse(c.req.query());
  const [shell, sessions, bills, pending] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAssemblySessions(db),
    findBillsForAdmin(db, {
      sessionId: filter.session,
      publishStatus: filter.status,
      kind: filter.kind,
      featured: filter.featured === "1",
    }),
    findPendingCandidatesForAdmin(db, { sessionId: filter.session }),
  ]);
  const sessionsById = new Map(
    sessions.map((session) => [session.id, session])
  );
  const items = bills.map((bill) =>
    toBillListItem(bill, {
      sessions: sessionsById,
      pendingBillIds: new Set(pending.map((candidate) => candidate.bill.id)),
    })
  );
  const selectedSession =
    filter.session === undefined ? undefined : sessionsById.get(filter.session);
  // 「この会期の下書きを全部公開」の件数（種類で絞っていても、会期の下書き全部を数える）。
  const sessionDrafts = selectedSession
    ? (
        await findBillsForAdmin(db, {
          sessionId: selectedSession.id,
          publishStatus: "draft",
        })
      ).length
    : 0;
  return {
    shell,
    filter: toBillListQuery(filter),
    sessions: sessions.map((session) => ({
      id: session.id,
      name: formatAssemblySessionName(session),
    })),
    selectedSession: selectedSession
      ? {
          id: selectedSession.id,
          name: formatAssemblySessionName(selectedSession),
          drafts: sessionDrafts,
        }
      : null,
    items,
  };
});

export const actions = {
  // まとめて公開する（チェックした議案、または会期の下書き全部）。
  publish: defineHandler.withValidator({ body: billPublishFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const changed =
        body.scope === "session"
          ? await publishDraftBillsInSession(db, body.sessionId)
          : await publishBills(db, body.ids);
      // 公開した議案ごとに記録する（すでに公開していた議案は含まない）。
      await recordAuditLogs(
        db,
        billPublishAuditEntries(admin, changed, "bill_published")
      );
      if (changed.length > 0) {
        const sources = await findBillPathSources(
          db,
          changed.map((bill) => bill.id)
        );
        await purgeCache({ paths: getPublicPathsForBills(sources) });
      }
      // 一覧の絞り込みは残す。
      const filter = toBillListQuery(billListQuerySchema.parse(c.req.query()));
      return redirectWithNotice(
        c,
        "/admin/bills",
        { kind: "published", count: changed.length },
        filter
      );
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "議案 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
