import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { findSessionOverviews } from "#src/features/assembly-sessions/server/services/session-overviews.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, sessions] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findSessionOverviews(db),
  ]);
  return { shell, sessions };
});

export const head = defineHead(() => {
  return {
    title: "会期 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
