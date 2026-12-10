import {
  type AuthApi,
  authErrorCode,
} from "#src/features/auth/server/auth-api.ts";
import type { Database } from "#src/lib/database.ts";
import {
  findAdminUserById,
  markTemporaryPassword,
} from "../repositories/admin-user-repository.ts";

/**
 * ほかの管理者のアカウントを作る・パスワードを設定し直す。
 * パスワードのハッシュの計算と保存は Better Auth（admin プラグイン）が行う。
 * 仮のパスワードは、記録にもログにも出さない。本人には、追加した人が別の手段で伝える。
 */

type Actor = { id: string; name: string };

type Outcome =
  | { ok: true; admin: { id: string; name: string; email: string } }
  | { ok: false; errors: Record<string, string> };

/**
 * 管理者を追加する。仮のパスワードで作り、最初のログインのあとに本人が変えるように
 * 印を付ける。メールは送らない。
 */
export async function createAdminUser(
  db: Database,
  api: AuthApi,
  input: {
    actor: Actor;
    headers: Headers;
    name: string;
    email: string;
    temporaryPassword: string;
  }
): Promise<Outcome> {
  let user: { id: string; name: string; email: string };
  try {
    ({ user } = await api.createUser({
      body: {
        name: input.name,
        email: input.email,
        password: input.temporaryPassword,
        role: "admin",
      },
      headers: input.headers,
    }));
  } catch (error) {
    const code = authErrorCode(error);
    if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return {
        ok: false,
        errors: { email: "このメールアドレスの管理者は、すでにいます" },
      };
    }
    if (code === "INVALID_EMAIL") {
      return {
        ok: false,
        errors: { email: "メールアドレスの形を確かめてください" },
      };
    }
    throw error;
  }
  await markTemporaryPassword(db, {
    actor: input.actor,
    admin: user,
    action: "admin_created",
  });
  return { ok: true, admin: user };
}

export type ResetPasswordResult =
  | { ok: true; admin: { id: string; name: string; email: string } }
  | { ok: false; reason: "not_found" | "self" };

/**
 * ほかの管理者の仮のパスワードを設定し直す（パスワードを忘れた人を助けるため）。
 * その人のセッションを消し、次のログインのあとにパスワードを変えるように印を付ける。
 * 自分のパスワードは、いまのパスワードを確かめて変える（アカウントの画面）。
 */
export async function resetAdminPassword(
  db: Database,
  api: AuthApi,
  input: {
    actor: Actor;
    headers: Headers;
    targetId: string;
    temporaryPassword: string;
  }
): Promise<ResetPasswordResult> {
  if (input.actor.id === input.targetId) {
    return { ok: false, reason: "self" };
  }
  const admin = await findAdminUserById(db, input.targetId);
  if (!admin) {
    return { ok: false, reason: "not_found" };
  }
  await api.setUserPassword({
    body: { userId: admin.id, newPassword: input.temporaryPassword },
    headers: input.headers,
  });
  await markTemporaryPassword(db, {
    actor: input.actor,
    admin,
    action: "admin_password_reset",
  });
  return { ok: true, admin };
}
