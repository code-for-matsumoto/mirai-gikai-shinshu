import { twoFactorTable, userTable } from "@auth-schema";
import { and, eq } from "void/db";
import {
  type AuditLogActor,
  buildAuditLogInsert,
} from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import type { Database } from "#src/lib/database.ts";
import { formatAdminLabel } from "../../shared/utils/admin-label.ts";

/**
 * ログインしている管理者の、自分のアカウントの読み書き（アカウントの画面）。
 * パスワードと2要素認証の秘密そのものは、Better Auth が読み書きする。
 */

/**
 * 自分のパスワードを変えたあとの処理。仮のパスワードの印を外し、記録を残す。
 * 記録には、変えた事実だけを残す（パスワードは入れない）。
 */
export async function markPasswordChanged(
  db: Database,
  actor: AuditLogActor & { id: string; email: string }
): Promise<void> {
  await db.batch([
    db
      .update(userTable)
      .set({ mustChangePassword: false, updatedAt: new Date() })
      .where(eq(userTable.id, actor.id)),
    buildAuditLogInsert(db, {
      actor,
      action: "password_changed",
      target: { type: "admin", id: actor.id, label: formatAdminLabel(actor) },
    }),
  ]);
}

/** 自分の2要素認証の状態。pendingSetup は、設定を始めて、まだコードで確かめていないこと。 */
export type TwoFactorStatus = { enabled: boolean; pendingSetup: boolean };

export async function findTwoFactorStatus(
  db: Database,
  userId: string
): Promise<TwoFactorStatus> {
  const [row] = await db
    .select({
      enabled: userTable.twoFactorEnabled,
      setupId: twoFactorTable.id,
      verified: twoFactorTable.verified,
    })
    .from(userTable)
    .leftJoin(twoFactorTable, eq(twoFactorTable.userId, userTable.id))
    .where(eq(userTable.id, userId));
  const enabled = row?.enabled === true;
  return {
    enabled,
    pendingSetup: !enabled && row?.setupId != null && row.verified === false,
  };
}

/** 始めたまま確かめていない、2要素認証の設定を取りやめる。 */
export async function cancelTwoFactorSetup(
  db: Database,
  userId: string
): Promise<void> {
  await db
    .delete(twoFactorTable)
    .where(
      and(eq(twoFactorTable.userId, userId), eq(twoFactorTable.verified, false))
    );
}
