import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import type { Database } from "#src/lib/database.ts";
import { formatAdminLabel } from "../../shared/utils/admin-label.ts";
import { type AuthApi, authErrorCode } from "../auth-api.ts";
import { markPasswordChanged } from "../repositories/account-repository.ts";

/**
 * 自分のアカウントの操作（パスワードの変更・2要素認証）。
 * Better Auth の API をサーバーの中で呼び、済んだら操作の記録を残す。
 * パスワード・2要素認証の秘密・バックアップコードは、記録にもログにも出さない。
 */

export type Actor = { id: string; name: string; email: string };

/** 入力の誤り（欄の名前 → 文）。画面の action は ValidationError にして返す。 */
export type FieldErrors = Record<string, string>;

type Outcome<T = Record<never, never>> =
  | ({ ok: true } & T)
  | { ok: false; errors: FieldErrors };

const WRONG_PASSWORD = "パスワードが違います";
const WRONG_CODE =
  "コードが違います。認証アプリに出ている、いまのコードを入れてください";

/** Better Auth のエラーのうち、入力の誤りとして返すもの。それ以外はそのまま投げる。 */
function toFieldErrors(
  error: unknown,
  fields: Partial<Record<string, string>>
): FieldErrors {
  const code = authErrorCode(error);
  const field = code ? fields[code] : undefined;
  if (!code || !field) {
    throw error;
  }
  const messages: Record<string, string> = {
    INVALID_PASSWORD: WRONG_PASSWORD,
    PASSWORD_TOO_SHORT: "パスワードが短すぎます",
    PASSWORD_TOO_LONG: "パスワードが長すぎます",
    INVALID_CODE: WRONG_CODE,
    TOTP_NOT_ENABLED:
      "2要素認証の設定が見つかりません。最初からやり直してください",
    TOTP_ALREADY_ENABLED: "2要素認証は、すでに有効です",
  };
  return { [field]: messages[code] ?? "入力を確かめてください" };
}

/**
 * 自分のパスワードを変える。いまのパスワードを確かめ、ほかのセッション（ほかの端末の
 * ログイン）を切る。この端末のセッションは作り直す（新しい Cookie は Void が応答に付ける）。
 */
export async function changeOwnPassword(
  db: Database,
  api: AuthApi,
  input: {
    actor: Actor;
    headers: Headers;
    currentPassword: string;
    newPassword: string;
  }
): Promise<Outcome> {
  try {
    await api.changePassword({
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      headers: input.headers,
    });
  } catch (error) {
    return {
      ok: false,
      errors: toFieldErrors(error, {
        INVALID_PASSWORD: "currentPassword",
        PASSWORD_TOO_SHORT: "newPassword",
        PASSWORD_TOO_LONG: "newPassword",
      }),
    };
  }
  await markPasswordChanged(db, input.actor);
  return { ok: true };
}

/**
 * 2要素認証の設定を始める。パスワードを確かめ、認証アプリに読み込ませる URI を返す。
 * この時点ではまだ有効にならない（confirmTwoFactorSetup でコードを確かめてから有効になる）。
 */
export async function startTwoFactorSetup(
  api: AuthApi,
  input: { headers: Headers; password: string }
): Promise<Outcome<{ totpUri: string }>> {
  try {
    const result = await api.enableTwoFactor({
      body: { password: input.password, method: "totp" },
      headers: input.headers,
    });
    if (!("totpURI" in result) || typeof result.totpURI !== "string") {
      throw new Error("2要素認証の設定を始められませんでした");
    }
    return { ok: true, totpUri: result.totpURI };
  } catch (error) {
    return {
      ok: false,
      errors: toFieldErrors(error, {
        INVALID_PASSWORD: "password",
        TOTP_ALREADY_ENABLED: "password",
      }),
    };
  }
}

/**
 * 認証アプリのコードを確かめて、2要素認証を有効にする。有効にしたら、
 * バックアップコードを返す（画面に1回だけ出す）。
 */
export async function confirmTwoFactorSetup(
  db: Database,
  api: AuthApi,
  input: { actor: Actor; headers: Headers; code: string }
): Promise<Outcome<{ backupCodes: string[] }>> {
  try {
    await api.verifyTOTP({
      body: { code: input.code },
      headers: input.headers,
    });
  } catch (error) {
    return {
      ok: false,
      errors: toFieldErrors(error, {
        INVALID_CODE: "code",
        TOTP_NOT_ENABLED: "code",
      }),
    };
  }
  const { backupCodes } = await api.viewBackupCodes({
    body: { userId: input.actor.id },
  });
  await recordSelfEvent(db, input.actor, "two_factor_enabled");
  return { ok: true, backupCodes };
}

/** 自分の2要素認証を外す。パスワードを確かめる。 */
export async function disableOwnTwoFactor(
  db: Database,
  api: AuthApi,
  input: { actor: Actor; headers: Headers; password: string }
): Promise<Outcome> {
  try {
    await api.disableTwoFactor({
      body: { password: input.password },
      headers: input.headers,
    });
  } catch (error) {
    return {
      ok: false,
      errors: toFieldErrors(error, { INVALID_PASSWORD: "password" }),
    };
  }
  await recordSelfEvent(db, input.actor, "two_factor_disabled");
  return { ok: true };
}

/** バックアップコードを作り直す（前のコードは使えなくなる）。パスワードを確かめる。 */
export async function regenerateBackupCodes(
  db: Database,
  api: AuthApi,
  input: { actor: Actor; headers: Headers; password: string }
): Promise<Outcome<{ backupCodes: string[] }>> {
  let backupCodes: string[];
  try {
    ({ backupCodes } = await api.generateBackupCodes({
      body: { password: input.password },
      headers: input.headers,
    }));
  } catch (error) {
    return {
      ok: false,
      errors: toFieldErrors(error, { INVALID_PASSWORD: "password" }),
    };
  }
  await recordSelfEvent(db, input.actor, "backup_codes_regenerated");
  return { ok: true, backupCodes };
}

function recordSelfEvent(
  db: Database,
  actor: Actor,
  action:
    | "two_factor_enabled"
    | "two_factor_disabled"
    | "backup_codes_regenerated"
): Promise<void> {
  return recordAuditLog(db, {
    actor,
    action,
    target: { type: "admin", id: actor.id, label: formatAdminLabel(actor) },
  });
}
