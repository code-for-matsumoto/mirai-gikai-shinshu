import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { revalidate as purgeCache } from "void/isr";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findFeaturedBillsForAdmin } from "#src/features/bills/server/repositories/bill-repository.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import {
  countBillsByThemeForAdmin,
  createTheme,
  findThemes,
} from "#src/features/themes/server/repositories/theme-repository.ts";
import { getPublicPathsForTheme } from "#src/features/themes/shared/utils/public-theme-paths.ts";
import { themeAuditEntry } from "#src/features/themes/shared/utils/theme-audit-entries.ts";
import { themeCreateFormSchema } from "#src/features/themes/shared/utils/theme-forms.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const THEMES_ADMIN_PATH = "/admin/themes";

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, themes, counts, featured] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findThemes(db),
    countBillsByThemeForAdmin(db),
    findFeaturedBillsForAdmin(db),
  ]);
  return {
    shell,
    themes: themes.map((theme) => ({
      id: theme.id,
      slug: theme.slug,
      name: theme.name,
      description: theme.description,
      sortOrder: theme.sortOrder,
      bills: counts.get(theme.id) ?? { total: 0, published: 0 },
    })),
    nextSortOrder: Math.min(
      9999,
      Math.max(0, ...themes.map((theme) => theme.sortOrder)) + 10
    ),
    featured: featured.map(({ bill, session }) => ({
      id: bill.id,
      sessionName: formatAssemblySessionName(session),
      numberLabel: formatBillNumber({
        series: bill.numberSeries,
        number: bill.number,
      }),
      title: bill.title,
      publishStatus: bill.publishStatus,
      featuredAt: bill.featuredAt ?? "",
    })),
    now: new Date().toISOString(),
  };
});

export const actions = {
  // テーマを足す。名前か URL に使う名前が重なれば、欄ごとの誤りにする。
  create: defineHandler.withValidator({ body: themeCreateFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await createTheme(db, body);
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      await recordAuditLog(
        db,
        themeAuditEntry(admin, result.theme, "theme_created")
      );
      await purgeCache({ paths: getPublicPathsForTheme(result.theme.slug) });
      return redirectWithNotice(c, THEMES_ADMIN_PATH, {
        kind: "theme_created",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "テーマ・注目の議案 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
