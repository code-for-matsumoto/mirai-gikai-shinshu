import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import {
  findAssemblySessionById,
  updateAssemblySessionForAdmin,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { findSessionOverviews } from "#src/features/assembly-sessions/server/services/session-overviews.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { sessionEditFormSchema } from "#src/features/assembly-sessions/shared/utils/session-edit-form.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  findBillPathSources,
  publishDraftBillsInSession,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import {
  getPublicPathsForBills,
  getPublicPathsForSession,
} from "#src/features/bills/shared/utils/public-bill-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function sessionIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/sessions/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const sessionId = sessionIdOf(c);
  const session =
    sessionId === null ? null : await findAssemblySessionById(db, sessionId);
  if (!session) {
    return c.notFound();
  }
  const [shell, overviews] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findSessionOverviews(db),
  ]);
  return {
    shell,
    session: {
      id: session.id,
      kind: session.kind,
      year: session.year,
      month: session.month,
      sessionNumber: session.sessionNumber,
      openedOn: session.openedOn,
      closedOn: session.closedOn,
      sourceUrl: session.sourceUrl,
    },
    name: formatAssemblySessionName(session),
    overview: overviews.find((overview) => overview.id === session.id) ?? null,
  };
});

export const actions = {
  // 会期の名前に関わる値と日程を保存する。
  save: defineHandler.withValidator({ body: sessionEditFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const sessionId = sessionIdOf(c);
      if (sessionId === null) {
        return c.notFound();
      }
      const result = await updateAssemblySessionForAdmin(db, sessionId, body);
      if (!result.ok) {
        if (result.reason === "not_found") {
          return c.notFound();
        }
        throw new ValidationError(
          result.reason === "duplicate_term"
            ? { month: "同じ種別・年・月の会期が、ほかにあります" }
            : { sessionNumber: "同じ回次の会期が、ほかにあります" }
        );
      }
      await purgeCache({
        paths: getPublicPathsForSession({ id: sessionId, ...body }),
      });
      return redirectWithNotice(c, `/admin/sessions/${sessionId}`, {
        kind: "session_saved",
      });
    }
  ),

  // この会期の下書きの議案を、すべて公開する。
  publishDrafts: defineHandler(async (c) => {
    requireAdmin(c);
    const sessionId = sessionIdOf(c);
    if (sessionId === null) {
      return c.notFound();
    }
    const changed = await publishDraftBillsInSession(db, sessionId);
    if (changed.length > 0) {
      const sources = await findBillPathSources(
        db,
        changed.map((bill) => bill.id)
      );
      await purgeCache({ paths: getPublicPathsForBills(sources) });
    }
    return redirectWithNotice(c, `/admin/sessions/${sessionId}`, {
      kind: "published",
      count: changed.length,
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "会期の編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
