import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findBillPathSources } from "#src/features/bills/server/repositories/bill-repository.ts";
import { getPublicPathsForBills } from "#src/features/bills/shared/utils/public-bill-paths.ts";
import {
  countBillsByThemeForAdmin,
  deleteTheme,
  findBillIdsByThemeId,
  findThemeById,
  updateTheme,
} from "#src/features/themes/server/repositories/theme-repository.ts";
import { getPublicPathsForTheme } from "#src/features/themes/shared/utils/public-theme-paths.ts";
import { themeAuditEntry } from "#src/features/themes/shared/utils/theme-audit-entries.ts";
import { themeEditFormSchema } from "#src/features/themes/shared/utils/theme-forms.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const THEMES_ADMIN_PATH = "/admin/themes";

function themeIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/themes/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const themeId = themeIdOf(c);
  const theme = themeId === null ? null : await findThemeById(db, themeId);
  if (!theme) {
    return c.notFound();
  }
  const [shell, counts] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    countBillsByThemeForAdmin(db),
  ]);
  return {
    shell,
    theme: {
      id: theme.id,
      slug: theme.slug,
      name: theme.name,
      description: theme.description,
      sortOrder: theme.sortOrder,
    },
    bills: counts.get(theme.id) ?? { total: 0, published: 0 },
  };
});

export const actions = {
  // 名前・説明・並び順を保存する（URL に使う名前は変えない）。
  save: defineHandler.withValidator({ body: themeEditFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const themeId = themeIdOf(c);
      const result =
        themeId === null ? null : await updateTheme(db, themeId, body);
      if (!result) {
        return c.notFound();
      }
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      await recordAuditLog(
        db,
        themeAuditEntry(admin, result.theme, "theme_updated")
      );
      // トップ・テーマの一覧・テーマのページと、その共有用の画像。議案のページに出る
      // テーマの名前は、数が多いので消さない（revalidate の秒数で入れ替わる）。
      await purgeCache({ paths: getPublicPathsForTheme(result.theme.slug) });
      return redirectWithNotice(c, `/admin/themes/${result.theme.id}`, {
        kind: "theme_saved",
      });
    }
  ),

  // テーマを消す。議案への付与も消える（議案は消えない）。確認の画面をはさむ。
  delete: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const themeId = themeIdOf(c);
    const theme = themeId === null ? null : await findThemeById(db, themeId);
    if (!theme) {
      return redirectWithNotice(c, THEMES_ADMIN_PATH, { kind: "not_found" });
    }
    // 消す前に、付いている議案を控える（その議案のページのキャッシュも消すため）。
    const billIds = await findBillIdsByThemeId(db, theme.id);
    const sources = await findBillPathSources(db, billIds);
    const deleted = await deleteTheme(db, theme.id);
    if (!deleted) {
      return redirectWithNotice(c, THEMES_ADMIN_PATH, { kind: "not_found" });
    }
    await recordAuditLog(db, themeAuditEntry(admin, deleted, "theme_deleted"));
    await purgeCache({
      paths: [
        ...new Set([
          ...getPublicPathsForTheme(deleted.slug),
          // 消したテーマのページへのリンクを、議案のページに残さない。
          ...getPublicPathsForBills(sources),
        ]),
      ],
    });
    return redirectWithNotice(c, THEMES_ADMIN_PATH, {
      kind: "theme_deleted",
      count: billIds.length,
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "テーマの編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
