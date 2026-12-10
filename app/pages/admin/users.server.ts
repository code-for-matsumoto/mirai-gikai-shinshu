import { defineHandler, defineHead, type InferProps } from "void";
import { getAuth } from "void/auth";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import {
  findAdminUsers,
  resetAdminTwoFactor,
  resumeAdmin,
  suspendAdmin,
} from "#src/features/admin-users/server/repositories/admin-user-repository.ts";
import {
  createAdminUser,
  resetAdminPassword,
} from "#src/features/admin-users/server/services/admin-user-service.ts";
import {
  createAdminFormSchema,
  resetAdminPasswordFormSchema,
  targetAdminFormSchema,
} from "#src/features/admin-users/shared/utils/admin-user-forms.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const USERS_PATH = "/admin/users";

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, admins] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAdminUsers(db),
  ]);
  return {
    shell,
    currentAdminId: admin.id,
    admins: admins.map((item) => ({
      id: item.id,
      name: item.name,
      email: item.email,
      suspended: item.suspended,
      twoFactorEnabled: item.twoFactorEnabled,
      mustChangePassword: item.mustChangePassword,
      createdAt: item.createdAt.toISOString(),
    })),
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 管理者を追加する。仮のパスワードで作る（メールは送らない）。
  create: defineHandler.withValidator({ body: createAdminFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await createAdminUser(db, getAuth(c).api, {
        actor: admin,
        headers: c.req.raw.headers,
        name: body.name,
        email: body.email,
        temporaryPassword: body.temporaryPassword,
      });
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      return redirectWithNotice(c, USERS_PATH, { kind: "admin_created" });
    }
  ),

  // 停止する。自分自身と、最後の1人の有効な管理者は停止できない（repository が確かめる）。
  suspend: defineHandler.withValidator({ body: targetAdminFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await suspendAdmin(db, {
        actor: admin,
        targetId: body.userId,
      });
      if (result.ok) {
        return redirectWithNotice(c, USERS_PATH, { kind: "admin_suspended" });
      }
      return redirectWithNotice(c, USERS_PATH, {
        kind:
          result.reason === "not_found"
            ? "not_found"
            : result.reason === "already_suspended"
              ? "already_done"
              : "suspend_refused",
      });
    }
  ),

  // 再開する。
  resume: defineHandler.withValidator({ body: targetAdminFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await resumeAdmin(db, {
        actor: admin,
        targetId: body.userId,
      });
      return redirectWithNotice(c, USERS_PATH, {
        kind: result.ok
          ? "admin_resumed"
          : result.reason === "not_found"
            ? "not_found"
            : "already_done",
      });
    }
  ),

  // ほかの管理者の2要素認証を外す（認証アプリの端末をなくした人のため）。
  resetTwoFactor: defineHandler.withValidator({ body: targetAdminFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const result = await resetAdminTwoFactor(db, {
        actor: admin,
        targetId: body.userId,
      });
      return redirectWithNotice(c, USERS_PATH, {
        kind: result.ok
          ? "admin_two_factor_reset"
          : result.reason === "not_enabled"
            ? "already_done"
            : "not_found",
      });
    }
  ),

  // ほかの管理者の仮のパスワードを設定し直す（パスワードを忘れた人のため）。
  resetPassword: defineHandler.withValidator({
    body: resetAdminPasswordFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c);
    const result = await resetAdminPassword(db, getAuth(c).api, {
      actor: admin,
      headers: c.req.raw.headers,
      targetId: body.userId,
      temporaryPassword: body.temporaryPassword,
    });
    return redirectWithNotice(c, USERS_PATH, {
      kind: result.ok ? "admin_password_reset" : "not_found",
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "管理者 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
