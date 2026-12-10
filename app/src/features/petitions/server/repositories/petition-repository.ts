import { assemblySessions, petitions } from "@schema";
import { and, asc, desc, eq, inArray, type SQL, sql } from "void/db";
import type { AssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  PetitionKind,
  PetitionPublishStatus,
  PetitionResult,
} from "../../shared/types/petition-values.ts";
import type { PetitionPathSource } from "../../shared/utils/public-petition-paths.ts";

export type Petition = typeof petitions.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/** D1 の1つのクエリに渡せる値は100個まで。ID の一覧は80個ずつに分ける。 */
const IDS_PER_STATEMENT = 80;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** 区分を、表示の並び（請願 → 陳情）にする式。 */
const KIND_ORDER = sql`case ${petitions.kind} when 'seigan' then 0 else 1 end`;

/** 公開ページ用。会期に付託された請願・陳情のうち、公開したものだけを番号の順に返す。 */
export async function findPublishedPetitionsBySessionId(
  db: Database,
  sessionId: number
): Promise<Petition[]> {
  return db
    .select()
    .from(petitions)
    .where(
      and(
        eq(petitions.sessionId, sessionId),
        eq(petitions.publishStatus, "published")
      )
    )
    .orderBy(KIND_ORDER, asc(petitions.number));
}

/** 公開ページ用。会期の、公開した請願・陳情の件数。 */
export async function countPublishedPetitionsBySessionId(
  db: Database,
  sessionId: number
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(petitions)
    .where(
      and(
        eq(petitions.sessionId, sessionId),
        eq(petitions.publishStatus, "published")
      )
    );
  return row?.count ?? 0;
}

/**
 * 公開ページ用。会期・区分・受理番号で、公開した請願・陳情を返す。
 * 下書きや、ないものなら null を返す。
 */
export async function findPublishedPetitionByNumber(
  db: Database,
  key: { sessionId: number; kind: PetitionKind; number: number }
): Promise<Petition | null> {
  const [row] = await db
    .select()
    .from(petitions)
    .where(
      and(
        eq(petitions.sessionId, key.sessionId),
        eq(petitions.kind, key.kind),
        eq(petitions.number, key.number),
        eq(petitions.publishStatus, "published")
      )
    )
    .limit(1);
  return row ?? null;
}

/** 管理画面の請願・陳情の一覧の絞り込み。指定しない項目では絞らない。 */
export type PetitionFilterForAdmin = {
  sessionId?: number;
  publishStatus?: PetitionPublishStatus;
  kind?: PetitionKind;
};

/** 管理画面用。下書きも含めて返す。会期の新しい順、会期の中は区分・番号の順。 */
export async function findPetitionsForAdmin(
  db: Database,
  filter: PetitionFilterForAdmin = {}
): Promise<Petition[]> {
  const conditions: SQL[] = [];
  if (filter.sessionId !== undefined) {
    conditions.push(eq(petitions.sessionId, filter.sessionId));
  }
  if (filter.publishStatus !== undefined) {
    conditions.push(eq(petitions.publishStatus, filter.publishStatus));
  }
  if (filter.kind !== undefined) {
    conditions.push(eq(petitions.kind, filter.kind));
  }
  const rows = await db
    .select({ petition: petitions })
    .from(petitions)
    .innerJoin(assemblySessions, eq(petitions.sessionId, assemblySessions.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      KIND_ORDER,
      asc(petitions.number)
    );
  return rows.map((row) => row.petition);
}

/** 管理画面用。請願・陳情と、その会期。下書きも返す。 */
export async function findPetitionForAdmin(
  db: Database,
  petitionId: number
): Promise<{ petition: Petition; session: AssemblySession } | null> {
  const [row] = await db
    .select({ petition: petitions, session: assemblySessions })
    .from(petitions)
    .innerJoin(assemblySessions, eq(petitions.sessionId, assemblySessions.id))
    .where(eq(petitions.id, petitionId))
    .limit(1);
  return row ?? null;
}

/** 管理画面で編集した値。 */
export type PetitionEditValues = {
  title: string;
  titleSetManually: boolean;
  committeeName: string | null;
  result: PetitionResult | null;
  decidedOn: string | null;
  sourceUrl: string;
};

/** 管理画面で編集した値で、請願・陳情を更新する。 */
export async function updatePetitionForAdmin(
  db: Database,
  petitionId: number,
  values: PetitionEditValues
): Promise<void> {
  await db
    .update(petitions)
    .set({ ...values, updatedAt: NOW })
    .where(eq(petitions.id, petitionId));
}

/** 公開の状態を切り替える。 */
export async function updatePetitionPublishStatus(
  db: Database,
  petitionId: number,
  publishStatus: PetitionPublishStatus
): Promise<void> {
  await db
    .update(petitions)
    .set({ publishStatus, updatedAt: NOW })
    .where(eq(petitions.id, petitionId));
}

/** まとめて公開したときに返す、請願・陳情の値。 */
export type ChangedPetition = Pick<
  Petition,
  "id" | "kind" | "number" | "title"
>;

const changedPetitionColumns = {
  id: petitions.id,
  kind: petitions.kind,
  number: petitions.number,
  // 操作の記録に、どの請願・陳情かを残すため。
  title: petitions.title,
};

/**
 * 選んだ請願・陳情のうち、下書きのものをまとめて公開する。公開したものを返す
 * （すでに公開していたものは含まない）。
 */
export async function publishPetitions(
  db: Database,
  petitionIds: number[]
): Promise<ChangedPetition[]> {
  const changed: ChangedPetition[] = [];
  for (const idChunk of chunk([...new Set(petitionIds)], IDS_PER_STATEMENT)) {
    changed.push(
      ...(await db
        .update(petitions)
        .set({ publishStatus: "published", updatedAt: NOW })
        .where(
          and(
            inArray(petitions.id, idChunk),
            eq(petitions.publishStatus, "draft")
          )
        )
        .returning(changedPetitionColumns))
    );
  }
  return changed;
}

/** 会期の下書きの請願・陳情を、すべて公開する。公開したものを返す。 */
export async function publishDraftPetitionsInSession(
  db: Database,
  sessionId: number
): Promise<ChangedPetition[]> {
  return db
    .update(petitions)
    .set({ publishStatus: "published", updatedAt: NOW })
    .where(
      and(
        eq(petitions.sessionId, sessionId),
        eq(petitions.publishStatus, "draft")
      )
    )
    .returning(changedPetitionColumns);
}

/**
 * 公開ページのキャッシュを消すのに使う、請願・陳情と会期の値。下書きのものも返す
 * （非公開にしたもののページも消すため）。
 */
export async function findPetitionPathSources(
  db: Database,
  petitionIds: number[]
): Promise<PetitionPathSource[]> {
  const sources: PetitionPathSource[] = [];
  for (const idChunk of chunk([...new Set(petitionIds)], IDS_PER_STATEMENT)) {
    sources.push(
      ...(await db
        .select({
          petition: {
            id: petitions.id,
            kind: petitions.kind,
            number: petitions.number,
          },
          session: {
            id: assemblySessions.id,
            kind: assemblySessions.kind,
            year: assemblySessions.year,
            month: assemblySessions.month,
          },
        })
        .from(petitions)
        .innerJoin(
          assemblySessions,
          eq(petitions.sessionId, assemblySessions.id)
        )
        .where(inArray(petitions.id, idChunk)))
    );
  }
  return sources;
}
