import { assemblySessions, petitionChangeCandidates, petitions } from "@schema";
import {
  and,
  asc,
  type BatchItem,
  desc,
  eq,
  inArray,
  type SQL,
  sql,
} from "void/db";
import type { AssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  PetitionChangeField,
  PetitionFieldChange,
} from "../../shared/types/petition-values.ts";
import {
  type PetitionCurrentValues,
  planPetitionCandidateApplication,
} from "../../shared/utils/petition-candidates.ts";
import type { Petition } from "./petition-repository.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const IDS_PER_STATEMENT = 80;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** 判断待ちの候補と、その請願・陳情・会期。 */
export type PendingPetitionCandidate = {
  id: number;
  changes: PetitionFieldChange[];
  sourceUrl: string;
  detectedAt: string;
  petition: Petition;
  session: AssemblySession;
};

/**
 * 管理画面用。判断待ちの候補を、会期の新しい順・区分・番号の順に返す。
 * 会期か請願・陳情を指定すると、それだけに絞る。
 */
export async function findPendingPetitionCandidatesForAdmin(
  db: Database,
  filter: { sessionId?: number; petitionId?: number } = {}
): Promise<PendingPetitionCandidate[]> {
  const conditions: SQL[] = [eq(petitionChangeCandidates.status, "pending")];
  if (filter.sessionId !== undefined) {
    conditions.push(eq(petitions.sessionId, filter.sessionId));
  }
  if (filter.petitionId !== undefined) {
    conditions.push(eq(petitions.id, filter.petitionId));
  }
  const rows = await db
    .select({
      candidate: petitionChangeCandidates,
      petition: petitions,
      session: assemblySessions,
    })
    .from(petitionChangeCandidates)
    .innerJoin(petitions, eq(petitionChangeCandidates.petitionId, petitions.id))
    .innerJoin(assemblySessions, eq(petitions.sessionId, assemblySessions.id))
    .where(and(...conditions))
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      sql`case ${petitions.kind} when 'seigan' then 0 else 1 end`,
      asc(petitions.number)
    );
  return rows.map(({ candidate, petition, session }) => ({
    id: candidate.id,
    changes: candidate.changes,
    sourceUrl: candidate.sourceUrl,
    detectedAt: candidate.detectedAt,
    petition,
    session,
  }));
}

/** 列の値が、渡した値と同じであること（空どうしも同じとみなす）。 */
function columnsAre(
  values: Partial<Record<PetitionChangeField, string | null>>
): SQL[] {
  return (Object.entries(values) as [PetitionChangeField, string | null][]).map(
    ([field, value]) => sql`${petitions[field]} is ${value}`
  );
}

export type ApplyPetitionCandidatesResult = {
  /** 書き換えた請願・陳情（公開ページのキャッシュを消すのに使う）。 */
  appliedPetitionIds: number[];
  applied: number;
  stale: number;
  invalid: number;
  /** 判断待ちでなかった（すでに判断した・ない）候補の数。 */
  skipped: number;
};

/**
 * 候補を反映する。候補の「変更前」が、いまの値と同じときだけ書き換える。
 * 書き込みは1回のバッチで、SQL の条件でも「変更前」を確かめる
 * （同時に手で直されたときに、上書きしないため）。
 */
export async function applyPetitionChangeCandidates(
  db: Database,
  candidateIds: number[]
): Promise<ApplyPetitionCandidatesResult> {
  const result: ApplyPetitionCandidatesResult = {
    appliedPetitionIds: [],
    applied: 0,
    stale: 0,
    invalid: 0,
    skipped: 0,
  };
  const ids = [...new Set(candidateIds)];
  if (ids.length === 0) {
    return result;
  }
  const rows = (
    await Promise.all(
      chunk(ids, IDS_PER_STATEMENT).map((idChunk) =>
        db
          .select({
            id: petitionChangeCandidates.id,
            changes: petitionChangeCandidates.changes,
            petition: {
              id: petitions.id,
              title: petitions.title,
              result: petitions.result,
              decidedOn: petitions.decidedOn,
            },
          })
          .from(petitionChangeCandidates)
          .innerJoin(
            petitions,
            eq(petitionChangeCandidates.petitionId, petitions.id)
          )
          .where(
            and(
              inArray(petitionChangeCandidates.id, idChunk),
              eq(petitionChangeCandidates.status, "pending")
            )
          )
      )
    )
  ).flat();
  result.skipped = ids.length - rows.length;
  const plan = planPetitionCandidateApplication(
    rows.map((row) => ({
      id: row.id,
      petitionId: row.petition.id,
      changes: row.changes,
    })),
    rows.map((row): PetitionCurrentValues => row.petition)
  );
  result.stale = plan.stale.length;
  result.invalid = plan.invalid.length;

  const statements: BatchItem<"sqlite">[] = [];
  for (const group of plan.groups) {
    for (const petitionIdChunk of chunk(group.petitionIds, IDS_PER_STATEMENT)) {
      statements.push(
        db
          .update(petitions)
          .set({
            ...(group.values as Partial<
              Pick<typeof petitions.$inferInsert, PetitionChangeField>
            >),
            updatedAt: NOW,
          })
          .where(
            and(
              inArray(petitions.id, petitionIdChunk),
              ...columnsAre(group.guards)
            )
          )
      );
    }
    // 書き換えたもの（いまの値が「変更後」になったもの）の候補だけを、反映済みにする。
    for (const candidateIdChunk of chunk(
      group.candidateIds,
      IDS_PER_STATEMENT
    )) {
      statements.push(
        db
          .update(petitionChangeCandidates)
          .set({ status: "applied", resolvedAt: NOW })
          .where(
            and(
              inArray(petitionChangeCandidates.id, candidateIdChunk),
              eq(petitionChangeCandidates.status, "pending"),
              sql`exists (select 1 from ${petitions} where ${petitions.id} = ${petitionChangeCandidates.petitionId} and ${and(...columnsAre(group.values))})`
            )
          )
      );
    }
    result.applied += group.candidateIds.length;
    result.appliedPetitionIds.push(...group.petitionIds);
  }
  for (const idChunk of chunk(plan.alreadyApplied, IDS_PER_STATEMENT)) {
    statements.push(
      db
        .update(petitionChangeCandidates)
        .set({ status: "applied", resolvedAt: NOW })
        .where(
          and(
            inArray(petitionChangeCandidates.id, idChunk),
            eq(petitionChangeCandidates.status, "pending")
          )
        )
    );
    result.applied += idChunk.length;
  }

  const [first, ...rest] = statements;
  if (first) {
    await db.batch([first, ...rest]);
  }
  return result;
}

/** 候補を「反映しない」にする。判断待ちだったものの数を返す。 */
export async function dismissPetitionChangeCandidates(
  db: Database,
  candidateIds: number[]
): Promise<number> {
  let count = 0;
  for (const idChunk of chunk([...new Set(candidateIds)], IDS_PER_STATEMENT)) {
    const rows = await db
      .update(petitionChangeCandidates)
      .set({ status: "dismissed", resolvedAt: NOW })
      .where(
        and(
          inArray(petitionChangeCandidates.id, idChunk),
          eq(petitionChangeCandidates.status, "pending")
        )
      )
      .returning({ id: petitionChangeCandidates.id });
    count += rows.length;
  }
  return count;
}

/** 会期の判断待ちの候補の ID（「この会期の候補を全部反映」に使う）。 */
export async function findPendingPetitionCandidateIdsBySession(
  db: Database,
  sessionId: number
): Promise<number[]> {
  const rows = await db
    .select({ id: petitionChangeCandidates.id })
    .from(petitionChangeCandidates)
    .innerJoin(petitions, eq(petitionChangeCandidates.petitionId, petitions.id))
    .where(
      and(
        eq(petitionChangeCandidates.status, "pending"),
        eq(petitions.sessionId, sessionId)
      )
    );
  return rows.map((row) => row.id);
}
