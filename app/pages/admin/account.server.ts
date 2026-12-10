import { defineHandler, defineHead, type InferProps } from "void";
import { getAuth } from "void/auth";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import {
  cancelTwoFactorSetup,
  findTwoFactorStatus,
} from "#src/features/auth/server/repositories/account-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  changeOwnPassword,
  confirmTwoFactorSetup,
  disableOwnTwoFactor,
  regenerateBackupCodes,
  startTwoFactorSetup,
} from "#src/features/auth/server/services/account-security.ts";
import {
  revealForThisResponse,
  takeReveal,
} from "#src/features/auth/server/two-factor-reveal.ts";
import {
  changePasswordFormSchema,
  confirmPasswordFormSchema,
  totpCodeFormSchema,
} from "#src/features/auth/shared/utils/account-forms.ts";
import { buildAccountSetupChecklist } from "#src/features/auth/shared/utils/account-setup.ts";
import { ADMIN_ACCOUNT_PATH } from "#src/features/auth/shared/utils/admin-path.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

/**
 * この画面は、仮のパスワードのまま・2要素認証を有効にしていない管理者も開ける
 * （ほかの管理画面は、ここで済ませるまで開けない）。済ませるための操作だけを置く。
 */
const ACCOUNT_PAGE = { allowPendingAccountSetup: true } as const;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c, ACCOUNT_PAGE);
  const twoFactor = await findTwoFactorStatus(db, admin.id);
  // 2要素認証の秘密とバックアップコードは、その操作の応答の1回だけ出す。
  const reveal = takeReveal(c.req.raw);
  const shell = await loadAdminShell(
    db,
    admin,
    // 秘密を出す応答は URL が変わらないので、前の操作の知らせを出さない。
    reveal ? {} : c.req.query()
  );
  const mustChangePassword = admin.mustChangePassword === true;
  return {
    shell,
    email: admin.email,
    mustChangePassword,
    twoFactor,
    // 管理画面を使う前に済ませること。同じリクエストの中で2要素認証を有効にした
    // ときも、DB のいまの値で決める。
    setupChecklist: buildAccountSetupChecklist({
      mustChangePassword,
      twoFactorEnabled: twoFactor.enabled,
    }),
    reveal,
  };
});

export const actions = {
  // 自分のパスワードを変える。ほかの端末のログインは切れる。
  changePassword: defineHandler.withValidator({
    body: changePasswordFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c, ACCOUNT_PAGE);
    const result = await changeOwnPassword(db, getAuth(c).api, {
      actor: admin,
      headers: c.req.raw.headers,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    if (!result.ok) {
      throw new ValidationError(result.errors);
    }
    return redirectWithNotice(c, ADMIN_ACCOUNT_PATH, {
      kind: "password_changed",
    });
  }),

  // 2要素認証の設定を始める（QR コードを出す）。何も返さず、同じ応答でページを描く。
  // 仮のパスワードのままなら始めない（ほかの管理者も知っているパスワードなので、
  // 先に本人だけが知るパスワードに変えてもらう）。
  startTwoFactor: defineHandler.withValidator({
    body: confirmPasswordFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c, ACCOUNT_PAGE);
    if (admin.mustChangePassword === true) {
      throw new ValidationError({
        password: "先に、上の「パスワードの変更」でパスワードを変えてください",
      });
    }
    const result = await startTwoFactorSetup(getAuth(c).api, {
      headers: c.req.raw.headers,
      password: body.password,
    });
    if (!result.ok) {
      throw new ValidationError(result.errors);
    }
    revealForThisResponse(c.req.raw, {
      kind: "setup",
      totpUri: result.totpUri,
    });
  }),

  // 認証アプリのコードを確かめて、有効にする。バックアップコードを同じ応答で出す。
  confirmTwoFactor: defineHandler.withValidator({ body: totpCodeFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c, ACCOUNT_PAGE);
      const result = await confirmTwoFactorSetup(db, getAuth(c).api, {
        actor: admin,
        headers: c.req.raw.headers,
        code: body.code,
      });
      if (!result.ok) {
        throw new ValidationError(result.errors);
      }
      revealForThisResponse(c.req.raw, {
        kind: "backup_codes",
        backupCodes: result.backupCodes,
        justEnabled: true,
      });
    }
  ),

  // 始めた設定を取りやめる。
  cancelTwoFactor: defineHandler(async (c) => {
    const admin = requireAdmin(c, ACCOUNT_PAGE);
    await cancelTwoFactorSetup(db, admin.id);
    return redirectWithNotice(c, ADMIN_ACCOUNT_PATH, {
      kind: "two_factor_setup_cancelled",
    });
  }),

  // 自分の2要素認証を外す（端末を替えるとき）。外したあとは、設定し直すまで
  // ほかの管理画面を開けない（requireAdmin）。
  disableTwoFactor: defineHandler.withValidator({
    body: confirmPasswordFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c, ACCOUNT_PAGE);
    const result = await disableOwnTwoFactor(db, getAuth(c).api, {
      actor: admin,
      headers: c.req.raw.headers,
      password: body.password,
    });
    if (!result.ok) {
      throw new ValidationError(result.errors);
    }
    return redirectWithNotice(c, ADMIN_ACCOUNT_PATH, {
      kind: "two_factor_disabled",
    });
  }),

  // バックアップコードを作り直す。同じ応答で出す。
  regenerateBackupCodes: defineHandler.withValidator({
    body: confirmPasswordFormSchema,
  })(async (c, { body }) => {
    const admin = requireAdmin(c, ACCOUNT_PAGE);
    const result = await regenerateBackupCodes(db, getAuth(c).api, {
      actor: admin,
      headers: c.req.raw.headers,
      password: body.password,
    });
    if (!result.ok) {
      throw new ValidationError(result.errors);
    }
    revealForThisResponse(c.req.raw, {
      kind: "backup_codes",
      backupCodes: result.backupCodes,
      justEnabled: false,
    });
  }),
};

export const head = defineHead(() => {
  return {
    title: "アカウント - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
