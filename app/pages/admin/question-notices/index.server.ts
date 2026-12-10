import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findQuestionNoticeSessionsForAdmin } from "#src/features/question-notices/server/repositories/question-notice-repository.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, sessions] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findQuestionNoticeSessionsForAdmin(db),
  ]);
  return {
    shell,
    sessions: sessions.map((summary) => ({
      id: summary.session.id,
      name: formatAssemblySessionName(summary.session),
      draft: summary.draft,
      published: summary.published,
    })),
    now: new Date().toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "発言通告 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
