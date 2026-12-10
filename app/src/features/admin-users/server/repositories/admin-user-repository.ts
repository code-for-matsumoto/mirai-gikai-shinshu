import { sessionTable, twoFactorTable, userTable } from "@auth-schema";
import { and, asc, eq, ne, sql } from "void/db";
import {
  type AuditLogActor,
  buildAuditLogInsert,
  recordAuditLog,
} from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import type { Database } from "#src/lib/database.ts";
import { formatAdminLabel } from "#src/features/auth/shared/utils/admin-label.ts";

/**
 * 管理者（Better Auth の user の表の、role が admin の行）の読み書き。
 * 停止（banned）は、Better Auth の admin プラグインと同じ列を使う。停止した人は、
 * プラグインがログイン（セッションを作ること）を断る。
 */

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  suspended: boolean;
  twoFactorEnabled: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
};

const ADMIN_ROLE = "admin";

/** 停止していない（banned が 0 か空の）こと。 */
const isActive = sql`coalesce(${userTable.banned}, 0) = 0`;

const adminColumns = {
  id: userTable.id,
  name: userTable.name,
  email: userTable.email,
  banned: userTable.banned,
  twoFactorEnabled: userTable.twoFactorEnabled,
  mustChangePassword: userTable.mustChangePassword,
  createdAt: userTable.createdAt,
};

type AdminRow = {
  id: string;
  name: string;
  email: string;
  banned: boolean | null;
  twoFactorEnabled: boolean | null;
  mustChangePassword: boolean | null;
  createdAt: Date;
};

function toAdminUser(row: AdminRow): AdminUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    suspended: row.banned === true,
    twoFactorEnabled: row.twoFactorEnabled === true,
    mustChangePassword: row.mustChangePassword === true,
    createdAt: row.createdAt,
  };
}

/** 管理者の一覧。有効な人を先に、その中は追加した順。 */
export async function findAdminUsers(db: Database): Promise<AdminUser[]> {
  const rows = await db
    .select(adminColumns)
    .from(userTable)
    .where(eq(userTable.role, ADMIN_ROLE))
    .orderBy(asc(userTable.createdAt), asc(userTable.id));
  return rows
    .map(toAdminUser)
    .sort((a, b) => Number(a.suspended) - Number(b.suspended));
}

export async function findAdminUserById(
  db: Database,
  id: string
): Promise<AdminUser | null> {
  const [row] = await db
    .select(adminColumns)
    .from(userTable)
    .where(and(eq(userTable.id, id), eq(userTable.role, ADMIN_ROLE)));
  return row ? toAdminUser(row) : null;
}

/** 停止していない管理者の数。 */
export async function countActiveAdmins(db: Database): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(userTable)
    .where(and(eq(userTable.role, ADMIN_ROLE), isActive));
  return row?.count ?? 0;
}

export type SuspendAdminResult =
  | { ok: true; admin: AdminUser }
  | {
      ok: false;
      reason:
        | "not_found"
        | "self"
        | "already_suspended"
        | "actor_inactive"
        | "last_active_admin";
    };

/**
 * 管理者を停止する。停止した人のセッションを消し、すぐに管理画面を使えなくする。
 *
 * 最後の1人の有効な管理者は停止できない。確かめと停止を、1つの UPDATE の条件で
 * 行う（D1 は書き込みを1つずつ順に行うので、2人が同時に互いを停止しようとしても、
 * あとの UPDATE は先の停止を見て、条件に合わずに何も変えない）。
 * 操作する人が、その時点で有効な管理者であることも、同じ条件で確かめる。
 */
export async function suspendAdmin(
  db: Database,
  input: { actor: AuditLogActor & { id: string }; targetId: string }
): Promise<SuspendAdminResult> {
  const { actor, targetId } = input;
  if (actor.id === targetId) {
    return { ok: false, reason: "self" };
  }
  const updated = await db
    .update(userTable)
    .set({
      banned: true,
      banReason: "管理画面で停止",
      banExpires: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(userTable.id, targetId),
        eq(userTable.role, ADMIN_ROLE),
        ne(userTable.id, actor.id),
        isActive,
        // 操作する人が、有効な管理者のままであること。
        sql`exists (select 1 from "user" as actor where actor.id = ${actor.id} and actor.role = ${ADMIN_ROLE} and coalesce(actor.banned, 0) = 0)`,
        // 停止したあとも、有効な管理者が1人以上残ること。
        sql`(select count(*) from "user" as other where other.role = ${ADMIN_ROLE} and coalesce(other.banned, 0) = 0 and other.id != ${targetId}) >= 1`
      )
    )
    .returning(adminColumns);

  const [row] = updated;
  if (!row) {
    return { ok: false, reason: await explainSuspendFailure(db, input) };
  }
  const admin = toAdminUser(row);
  await db.batch([
    db.delete(sessionTable).where(eq(sessionTable.userId, admin.id)),
    buildAuditLogInsert(db, {
      actor,
      action: "admin_suspended",
      target: { type: "admin", id: admin.id, label: formatAdminLabel(admin) },
    }),
  ]);
  return { ok: true, admin };
}

/** 停止できなかった理由を、いまの値から探す。 */
async function explainSuspendFailure(
  db: Database,
  input: { actor: { id: string }; targetId: string }
): Promise<Exclude<SuspendAdminResult, { ok: true }>["reason"]> {
  const [target, actor] = await Promise.all([
    findAdminUserById(db, input.targetId),
    findAdminUserById(db, input.actor.id),
  ]);
  if (!target) {
    return "not_found";
  }
  if (target.suspended) {
    return "already_suspended";
  }
  if (!actor || actor.suspended) {
    return "actor_inactive";
  }
  return "last_active_admin";
}

export type ResumeAdminResult =
  | { ok: true; admin: AdminUser }
  | { ok: false; reason: "not_found" | "not_suspended" };

/** 停止した管理者を、再開する（またログインできるようにする）。 */
export async function resumeAdmin(
  db: Database,
  input: { actor: AuditLogActor; targetId: string }
): Promise<ResumeAdminResult> {
  const [row] = await db
    .update(userTable)
    .set({
      banned: false,
      banReason: null,
      banExpires: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(userTable.id, input.targetId),
        eq(userTable.role, ADMIN_ROLE),
        eq(userTable.banned, true)
      )
    )
    .returning(adminColumns);
  if (!row) {
    const target = await findAdminUserById(db, input.targetId);
    return { ok: false, reason: target ? "not_suspended" : "not_found" };
  }
  const admin = toAdminUser(row);
  await recordAuditLog(db, {
    actor: input.actor,
    action: "admin_resumed",
    target: { type: "admin", id: admin.id, label: formatAdminLabel(admin) },
  });
  return { ok: true, admin };
}

export type ResetTwoFactorResult =
  | { ok: true; admin: AdminUser }
  | { ok: false; reason: "not_found" | "self" | "not_enabled" };

/**
 * ほかの管理者の2要素認証を外す（認証アプリの端末をなくした人を助けるため）。
 * 2要素認証の秘密とバックアップコードを消し、その人のセッションも消す
 * （なくした端末にログインしたままの画面が残っていても、使えなくするため）。
 * 自分の2要素認証は、パスワードを確かめて外す（アカウントの画面）。
 */
export async function resetAdminTwoFactor(
  db: Database,
  input: { actor: AuditLogActor & { id: string }; targetId: string }
): Promise<ResetTwoFactorResult> {
  if (input.actor.id === input.targetId) {
    return { ok: false, reason: "self" };
  }
  const admin = await findAdminUserById(db, input.targetId);
  if (!admin) {
    return { ok: false, reason: "not_found" };
  }
  const [setup] = await db
    .select({ id: twoFactorTable.id })
    .from(twoFactorTable)
    .where(eq(twoFactorTable.userId, admin.id));
  if (!admin.twoFactorEnabled && !setup) {
    return { ok: false, reason: "not_enabled" };
  }
  await db.batch([
    db
      .update(userTable)
      .set({ twoFactorEnabled: false, updatedAt: new Date() })
      .where(eq(userTable.id, admin.id)),
    db.delete(twoFactorTable).where(eq(twoFactorTable.userId, admin.id)),
    db.delete(sessionTable).where(eq(sessionTable.userId, admin.id)),
    buildAuditLogInsert(db, {
      actor: input.actor,
      action: "admin_two_factor_reset",
      target: { type: "admin", id: admin.id, label: formatAdminLabel(admin) },
    }),
  ]);
  return { ok: true, admin: { ...admin, twoFactorEnabled: false } };
}

/**
 * 仮のパスワードを設定したあとの処理。次のログインのあとにパスワードを変えるように
 * 印を付け、記録を残す。パスワードの設定そのもの（ハッシュの計算）は Better Auth が行う。
 * action は、管理者を追加したとき（admin_created）か、ほかの管理者のパスワードを
 * 設定し直したとき（admin_password_reset。その人のセッションも消す）。
 */
export async function markTemporaryPassword(
  db: Database,
  input: {
    actor: AuditLogActor;
    admin: Pick<AdminUser, "id" | "name" | "email">;
    action: "admin_created" | "admin_password_reset";
  }
): Promise<void> {
  const { admin } = input;
  const statements = [
    db
      .update(userTable)
      .set({ mustChangePassword: true, updatedAt: new Date() })
      .where(eq(userTable.id, admin.id)),
    buildAuditLogInsert(db, {
      actor: input.actor,
      action: input.action,
      target: { type: "admin", id: admin.id, label: formatAdminLabel(admin) },
    }),
  ] as const;
  if (input.action === "admin_password_reset") {
    await db.batch([
      ...statements,
      db.delete(sessionTable).where(eq(sessionTable.userId, admin.id)),
    ]);
    return;
  }
  await db.batch(statements);
}
