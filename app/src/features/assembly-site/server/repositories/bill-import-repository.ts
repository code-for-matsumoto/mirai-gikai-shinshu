import { billChangeCandidates, bills } from "@schema";
import { type BatchItem, eq, inArray, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type {
  BillImportPlan,
  ExistingBill,
  ExistingCandidate,
  NewBillValues,
} from "../../shared/utils/plan-bill-import.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/**
 * D1 の1つのクエリに渡せる値は100個まで。議案1件の挿入は13個の値を使うので
 * 7件ずつに分ける。候補1件の挿入は、渡す3個に、状態の既定値（"pending"）も
 * 値として加わって4個になるので、20件ずつに分ける。ID の一覧も80個ずつにする。
 */
const BILLS_PER_INSERT = 7;
const CANDIDATES_PER_INSERT = 20;
const IDS_PER_STATEMENT = 80;

/** 取り込みの判断に使うため、会期の議案を下書きも含めてすべて返す。 */
export async function findBillsForImport(
  db: Database,
  sessionIds: number[]
): Promise<ExistingBill[]> {
  if (sessionIds.length === 0) {
    return [];
  }
  return db
    .select({
      id: bills.id,
      sessionId: bills.sessionId,
      numberSeries: bills.numberSeries,
      number: bills.number,
      title: bills.title,
      kind: bills.kind,
      kindSetManually: bills.kindSetManually,
      submittingCommittee: bills.submittingCommittee,
      introducedOn: bills.introducedOn,
      decidedOn: bills.decidedOn,
      result: bills.result,
      sourceUrl: bills.sourceUrl,
      publishStatus: bills.publishStatus,
    })
    .from(bills)
    .where(inArray(bills.sessionId, sessionIds));
}

/** 会期の議案の「変更の候補」を、状態にかかわらず返す。 */
export async function findChangeCandidatesForImport(
  db: Database,
  sessionIds: number[]
): Promise<ExistingCandidate[]> {
  if (sessionIds.length === 0) {
    return [];
  }
  return db
    .select({
      id: billChangeCandidates.id,
      billId: billChangeCandidates.billId,
      status: billChangeCandidates.status,
      changes: billChangeCandidates.changes,
    })
    .from(billChangeCandidates)
    .innerJoin(bills, eq(billChangeCandidates.billId, bills.id))
    .where(inArray(bills.sessionId, sessionIds));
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
 * D1 の無料枠は1回の呼び出しあたりのクエリの数に上限があるので、
 * 同じ値に更新する議案（同じ日に同じ結果で議決した議案など）は1つの文にまとめる。
 */
export async function applyBillImportPlan(
  db: Database,
  plan: BillImportPlan,
  sourceUrl: string
): Promise<void> {
  const statements: BatchItem<"sqlite">[] = [];

  for (const rows of chunk<NewBillValues>(plan.creates, BILLS_PER_INSERT)) {
    statements.push(
      db
        .insert(bills)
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
    group.ids.push(update.billId);
    updatesByValues.set(key, group);
  }
  for (const { values, ids } of updatesByValues.values()) {
    for (const idChunk of chunk(ids, IDS_PER_STATEMENT)) {
      statements.push(
        db
          .update(bills)
          .set({ ...values, updatedAt: NOW })
          .where(inArray(bills.id, idChunk))
      );
    }
  }

  for (const idChunk of chunk(plan.candidateDeletes, IDS_PER_STATEMENT)) {
    statements.push(
      db
        .delete(billChangeCandidates)
        .where(inArray(billChangeCandidates.id, idChunk))
    );
  }
  for (const { candidateId, changes } of plan.candidateUpdates) {
    statements.push(
      db
        .update(billChangeCandidates)
        .set({ changes, sourceUrl, detectedAt: NOW })
        .where(eq(billChangeCandidates.id, candidateId))
    );
  }
  for (const rows of chunk(plan.candidateCreates, CANDIDATES_PER_INSERT)) {
    statements.push(
      db
        .insert(billChangeCandidates)
        .values(
          rows.map(({ billId, changes }) => ({ billId, changes, sourceUrl }))
        )
    );
  }

  const [first, ...rest] = statements;
  if (first) {
    await db.batch([first, ...rest]);
  }
}
