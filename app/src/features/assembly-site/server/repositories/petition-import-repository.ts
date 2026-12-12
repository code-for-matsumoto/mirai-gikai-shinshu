import { petitionChangeCandidates, petitions } from "@schema";
import { type BatchItem, eq, inArray, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type {
  ExistingPetition,
  ExistingPetitionCandidate,
  NewPetitionValues,
  PetitionImportPlan,
} from "../../shared/utils/plan-petition-import.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/**
 * D1 の1つのクエリに渡せる値は100個まで。請願・陳情1件の挿入は9個の値を使うので
 * 10件ずつに分ける。候補1件の挿入は、渡す3個に、状態の既定値（"pending"）も
 * 値として加わって4個になるので、20件ずつに分ける。ID の一覧も80個ずつにする。
 */
const PETITIONS_PER_INSERT = 10;
const CANDIDATES_PER_INSERT = 20;
const IDS_PER_STATEMENT = 80;

/** 取り込みの判断に使うため、会期の請願・陳情を下書きも含めてすべて返す。 */
export async function findPetitionsForImport(
  db: Database,
  sessionIds: number[]
): Promise<ExistingPetition[]> {
  if (sessionIds.length === 0) {
    return [];
  }
  return db
    .select({
      id: petitions.id,
      sessionId: petitions.sessionId,
      kind: petitions.kind,
      number: petitions.number,
      title: petitions.title,
      titleSetManually: petitions.titleSetManually,
      result: petitions.result,
      decidedOn: petitions.decidedOn,
      sourceUrl: petitions.sourceUrl,
      publishStatus: petitions.publishStatus,
    })
    .from(petitions)
    .where(inArray(petitions.sessionId, sessionIds));
}

/** 会期の請願・陳情の「変更の候補」を、状態にかかわらず返す。 */
export async function findPetitionCandidatesForImport(
  db: Database,
  sessionIds: number[]
): Promise<ExistingPetitionCandidate[]> {
  if (sessionIds.length === 0) {
    return [];
  }
  return db
    .select({
      id: petitionChangeCandidates.id,
      petitionId: petitionChangeCandidates.petitionId,
      status: petitionChangeCandidates.status,
      changes: petitionChangeCandidates.changes,
    })
    .from(petitionChangeCandidates)
    .innerJoin(petitions, eq(petitionChangeCandidates.petitionId, petitions.id))
    .where(inArray(petitions.sessionId, sessionIds));
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * 取り込みの計画を、1つのバッチ（すべて成功するか、すべて取り消すか）で書き込む。
 * 同じ値に更新するもの（同じ日に同じ結果で決まったものなど）は1つの文にまとめる
 * （D1 の無料枠は、1回の呼び出しあたりのクエリの数に上限があるため）。
 */
export async function applyPetitionImportPlan(
  db: Database,
  plan: PetitionImportPlan,
  sourceUrl: string
): Promise<void> {
  const statements: BatchItem<"sqlite">[] = [];

  for (const rows of chunk<NewPetitionValues>(
    plan.creates,
    PETITIONS_PER_INSERT
  )) {
    statements.push(
      db
        .insert(petitions)
        .values(
          rows.map((row) => ({ ...row, publishStatus: "draft" as const }))
        )
    );
  }

  const updatesByValues = new Map<string, { values: object; ids: number[] }>();
  for (const update of plan.updates) {
    const key = JSON.stringify(
      Object.entries(update.values).sort(([a], [b]) => a.localeCompare(b))
    );
    const group = updatesByValues.get(key) ?? {
      values: update.values,
      ids: [],
    };
    group.ids.push(update.petitionId);
    updatesByValues.set(key, group);
  }
  for (const { values, ids } of updatesByValues.values()) {
    for (const idChunk of chunk(ids, IDS_PER_STATEMENT)) {
      statements.push(
        db
          .update(petitions)
          .set({ ...values, updatedAt: NOW })
          .where(inArray(petitions.id, idChunk))
      );
    }
  }

  for (const idChunk of chunk(plan.candidateDeletes, IDS_PER_STATEMENT)) {
    statements.push(
      db
        .delete(petitionChangeCandidates)
        .where(inArray(petitionChangeCandidates.id, idChunk))
    );
  }
  for (const { candidateId, changes } of plan.candidateUpdates) {
    statements.push(
      db
        .update(petitionChangeCandidates)
        .set({ changes, sourceUrl, detectedAt: NOW })
        .where(eq(petitionChangeCandidates.id, candidateId))
    );
  }
  for (const rows of chunk(plan.candidateCreates, CANDIDATES_PER_INSERT)) {
    statements.push(
      db.insert(petitionChangeCandidates).values(
        rows.map(({ petitionId, changes }) => ({
          petitionId,
          changes,
          sourceUrl,
        }))
      )
    );
  }

  const [first, ...rest] = statements;
  if (first) {
    await db.batch([first, ...rest]);
  }
}
