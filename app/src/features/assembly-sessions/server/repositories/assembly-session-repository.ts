import { assemblySessions } from "@schema";
import { and, desc, eq, ne, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type { AssemblySessionKind } from "../../shared/types/assembly-session-values.ts";
import type { SessionEditValues } from "../../shared/utils/session-edit-form.ts";

export type AssemblySession = typeof assemblySessions.$inferSelect;
export type NewAssemblySession = Omit<
  typeof assemblySessions.$inferInsert,
  "id" | "createdAt" | "updatedAt"
>;

/**
 * 会期を作る。同じ種別・年・月の会期がすでにあれば、一意制約で失敗する。
 * 会期には公開の状態がない（日付と回次は県議会が公表している事実のため）。
 */
export async function createAssemblySession(
  db: Database,
  input: NewAssemblySession
): Promise<AssemblySession> {
  const [created] = await db.insert(assemblySessions).values(input).returning();
  return created;
}

/** 会期を、新しい順にすべて返す。 */
export async function findAssemblySessions(
  db: Database
): Promise<AssemblySession[]> {
  return db
    .select()
    .from(assemblySessions)
    .orderBy(desc(assemblySessions.year), desc(assemblySessions.month));
}

export async function findAssemblySessionById(
  db: Database,
  id: number
): Promise<AssemblySession | null> {
  const [session] = await db
    .select()
    .from(assemblySessions)
    .where(eq(assemblySessions.id, id));
  return session ?? null;
}

/** 種別・年・月（令和8年11月定例会なら regular・2026・11）で会期を探す。 */
export async function findAssemblySessionByTerm(
  db: Database,
  term: { kind: AssemblySessionKind; year: number; month: number }
): Promise<AssemblySession | null> {
  const [session] = await db
    .select()
    .from(assemblySessions)
    .where(
      and(
        eq(assemblySessions.kind, term.kind),
        eq(assemblySessions.year, term.year),
        eq(assemblySessions.month, term.month)
      )
    );
  return session ?? null;
}

/**
 * 県議会サイトから読んだ事実（出典の URL・開会日・閉会日）で会期を更新する。
 * 渡した列だけを変える。
 */
export async function updateAssemblySessionFacts(
  db: Database,
  id: number,
  values: Partial<
    Pick<NewAssemblySession, "sourceUrl" | "openedOn" | "closedOn">
  >
): Promise<void> {
  if (Object.keys(values).length === 0) {
    return;
  }
  await db
    .update(assemblySessions)
    .set({
      ...values,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
    })
    .where(eq(assemblySessions.id, id));
}

export type UpdateAssemblySessionResult =
  | { ok: true }
  | { ok: false; reason: "duplicate_term" | "duplicate_number" | "not_found" };

/**
 * 管理画面で編集した値で、会期を更新する。
 * 同じ種別・年・月の会期、同じ回次の会期がほかにあれば、更新せずに理由を返す。
 */
export async function updateAssemblySessionForAdmin(
  db: Database,
  id: number,
  values: SessionEditValues
): Promise<UpdateAssemblySessionResult> {
  const [sameTerm] = await db
    .select({ id: assemblySessions.id })
    .from(assemblySessions)
    .where(
      and(
        eq(assemblySessions.kind, values.kind),
        eq(assemblySessions.year, values.year),
        eq(assemblySessions.month, values.month),
        ne(assemblySessions.id, id)
      )
    );
  if (sameTerm) {
    return { ok: false, reason: "duplicate_term" };
  }
  if (values.sessionNumber !== null) {
    const [sameNumber] = await db
      .select({ id: assemblySessions.id })
      .from(assemblySessions)
      .where(
        and(
          eq(assemblySessions.sessionNumber, values.sessionNumber),
          ne(assemblySessions.id, id)
        )
      );
    if (sameNumber) {
      return { ok: false, reason: "duplicate_number" };
    }
  }
  const updated = await db
    .update(assemblySessions)
    .set({
      ...values,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
    })
    .where(eq(assemblySessions.id, id))
    .returning({ id: assemblySessions.id });
  return updated.length > 0 ? { ok: true } : { ok: false, reason: "not_found" };
}
