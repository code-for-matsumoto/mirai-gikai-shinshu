import { assemblySessions, billChangeCandidates, bills } from "@schema";
import {
  and,
  type BatchItem,
  count,
  desc,
  eq,
  inArray,
  type SQL,
  sql,
} from "void/db";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type { BillPublishStatus } from "#src/features/bills/shared/types/bill-values.ts";
import { compareBillNumbers } from "#src/features/bills/shared/utils/bill-number.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  BillChangeCandidateStatus,
  BillChangeField,
  BillFieldChange,
} from "../../shared/types/bill-change-candidate-values.ts";
import {
  type BillCurrentValues,
  planCandidateApplication,
} from "../../shared/utils/apply-change-candidates.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/** D1 の1つのクエリに渡せる値は100個まで。ID の一覧は80個ずつに分ける。 */
const IDS_PER_STATEMENT = 80;

/** 管理画面で候補を見せるための、候補・議案・会期の組。 */
export type ChangeCandidateForAdmin = {
  id: number;
  status: BillChangeCandidateStatus;
  changes: BillFieldChange[];
  sourceUrl: string;
  detectedAt: string;
  resolvedAt: string | null;
  bill: BillCurrentValues & {
    number: number;
    publishStatus: BillPublishStatus;
    sessionId: number;
  };
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
};

const candidateColumns = {
  id: billChangeCandidates.id,
  status: billChangeCandidates.status,
  changes: billChangeCandidates.changes,
  sourceUrl: billChangeCandidates.sourceUrl,
  detectedAt: billChangeCandidates.detectedAt,
  resolvedAt: billChangeCandidates.resolvedAt,
  bill: {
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
    publishStatus: bills.publishStatus,
  },
  session: {
    id: assemblySessions.id,
    kind: assemblySessions.kind,
    year: assemblySessions.year,
    month: assemblySessions.month,
  },
};

function selectCandidates(db: Database, where: SQL | undefined) {
  return db
    .select(candidateColumns)
    .from(billChangeCandidates)
    .innerJoin(bills, eq(billChangeCandidates.billId, bills.id))
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(where);
}

/**
 * 判断待ちの候補を、会期の新しい順、会期の中は議案の番号の順に返す。
 * sessionId を渡すと、その会期の候補だけを返す。
 */
export async function findPendingCandidatesForAdmin(
  db: Database,
  filter: { sessionId?: number; billId?: number } = {}
): Promise<ChangeCandidateForAdmin[]> {
  const rows = await selectCandidates(
    db,
    and(
      eq(billChangeCandidates.status, "pending"),
      filter.sessionId === undefined
        ? undefined
        : eq(bills.sessionId, filter.sessionId),
      filter.billId === undefined ? undefined : eq(bills.id, filter.billId)
    )
  );
  return rows.sort(
    (a, b) =>
      b.session.year - a.session.year ||
      b.session.month - a.session.month ||
      a.session.kind.localeCompare(b.session.kind) ||
      compareBillNumbers(
        { series: a.bill.numberSeries, number: a.bill.number },
        { series: b.bill.numberSeries, number: b.bill.number }
      )
  );
}

/** 最近「反映しない」とした候補を、新しい順に返す（取り消せるように見せる）。 */
export async function findRecentlyDismissedCandidatesForAdmin(
  db: Database,
  limit = 20
): Promise<ChangeCandidateForAdmin[]> {
  return selectCandidates(db, eq(billChangeCandidates.status, "dismissed"))
    .orderBy(
      desc(billChangeCandidates.resolvedAt),
      desc(billChangeCandidates.id)
    )
    .limit(limit);
}

/** 判断待ちの候補の数を、会期ごとに返す。 */
export async function countPendingCandidatesBySession(
  db: Database
): Promise<Map<number, number>> {
  const rows = await db
    .select({ sessionId: bills.sessionId, count: count() })
    .from(billChangeCandidates)
    .innerJoin(bills, eq(billChangeCandidates.billId, bills.id))
    .where(eq(billChangeCandidates.status, "pending"))
    .groupBy(bills.sessionId);
  return new Map(rows.map((row) => [row.sessionId, row.count]));
}

/** 判断待ちの候補の、全部の数。 */
export async function countPendingCandidates(db: Database): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(billChangeCandidates)
    .where(eq(billChangeCandidates.status, "pending"));
  return row?.count ?? 0;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

const BILL_COLUMNS: Record<
  BillChangeField,
  | typeof bills.title
  | typeof bills.submittingCommittee
  | typeof bills.introducedOn
  | typeof bills.decidedOn
  | typeof bills.result
> = {
  title: bills.title,
  submittingCommittee: bills.submittingCommittee,
  introducedOn: bills.introducedOn,
  decidedOn: bills.decidedOn,
  result: bills.result,
};

/** 議案の列が、それぞれ渡した値であること（NULL も比べられるよう IS で比べる）。 */
function columnsAre(
  values: Partial<Record<BillChangeField, string | null>>
): SQL[] {
  return (Object.entries(values) as [BillChangeField, string | null][]).map(
    ([field, value]) => sql`${BILL_COLUMNS[field]} is ${value}`
  );
}

function groupKey(value: object): string {
  return JSON.stringify(
    Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
  );
}

export type ApplyCandidatesResult = {
  /** 反映した候補の議案。公開ページのキャッシュを消すのに使う。 */
  appliedBillIds: number[];
  applied: number;
  /** 変更前の値が、いまの議案と違ったので反映しなかった候補の数。 */
  stale: number;
  /** 反映すると議案の決まりに反するので反映しなかった候補の数。 */
  invalid: number;
  /** 判断待ちでなくなっていたなど、ほかの理由で反映しなかった候補の数。 */
  skipped: number;
};

/**
 * 判断待ちの候補を、議案に反映する。候補は丸ごと反映する。
 * 反映の前に、候補の「変更前」の値が、いまの議案の値と同じかを確かめる。
 * 違えば（だれかが先に手で直していれば）反映しない。確かめてから書くまでの間に
 * 直された場合も、書くときの条件で弾く。すべての書き込みは1つのバッチで行う。
 */
export async function applyChangeCandidates(
  db: Database,
  candidateIds: number[]
): Promise<ApplyCandidatesResult> {
  const result: ApplyCandidatesResult = {
    appliedBillIds: [],
    applied: 0,
    stale: 0,
    invalid: 0,
    skipped: 0,
  };
  const ids = [...new Set(candidateIds)];
  if (ids.length === 0) {
    return result;
  }
  const candidates = (
    await Promise.all(
      chunk(ids, IDS_PER_STATEMENT).map((idChunk) =>
        selectCandidates(
          db,
          and(
            inArray(billChangeCandidates.id, idChunk),
            eq(billChangeCandidates.status, "pending")
          )
        )
      )
    )
  ).flat();
  const plan = planCandidateApplication(
    candidates.map((candidate) => ({
      id: candidate.id,
      billId: candidate.bill.id,
      changes: candidate.changes,
    })),
    candidates.map((candidate) => candidate.bill)
  );
  result.stale = plan.stale.length;
  result.invalid = plan.invalid.length;

  const statements: BatchItem<"sqlite">[] = [];
  const markApplied = (
    candidateIdChunk: number[],
    expected: Partial<Record<BillChangeField, string | null>>
  ) =>
    db
      .update(billChangeCandidates)
      .set({ status: "applied", resolvedAt: NOW })
      .where(
        and(
          inArray(billChangeCandidates.id, candidateIdChunk),
          eq(billChangeCandidates.status, "pending"),
          sql`exists (select 1 from ${bills} where ${bills.id} = ${billChangeCandidates.billId} and ${and(...columnsAre(expected))})`
        )
      );

  // 同じ書き換え（同じ変更前・変更後）の議案は、1つの文にまとめる。
  // 採決の日は、多くの議案が「議決日なし → 同じ日、結果なし → 原案可決」になる。
  const updateGroups = new Map<
    string,
    {
      values: (typeof plan.updates)[number]["values"];
      guards: (typeof plan.updates)[number]["guards"];
      expected: (typeof plan.updates)[number]["expected"];
      billIds: number[];
      candidateIds: number[];
    }
  >();
  for (const update of plan.updates) {
    const key = groupKey({ values: update.values, guards: update.guards });
    const group = updateGroups.get(key) ?? {
      values: update.values,
      guards: update.guards,
      expected: update.expected,
      billIds: [],
      candidateIds: [],
    };
    group.billIds.push(update.billId);
    group.candidateIds.push(update.candidateId);
    updateGroups.set(key, group);
  }
  for (const group of updateGroups.values()) {
    // 議決日・議決の結果を変える候補は、その日時を残す（更新情報の「議決結果」）。
    const touchesResult =
      "decidedOn" in group.values || "result" in group.values;
    for (const billIdChunk of chunk(group.billIds, IDS_PER_STATEMENT)) {
      statements.push(
        db
          .update(bills)
          .set({
            ...group.values,
            ...(touchesResult ? { resultUpdatedAt: NOW } : {}),
            updatedAt: NOW,
          })
          .where(
            and(inArray(bills.id, billIdChunk), ...columnsAre(group.guards))
          )
      );
    }
    for (const candidateIdChunk of chunk(
      group.candidateIds,
      IDS_PER_STATEMENT
    )) {
      statements.push(markApplied(candidateIdChunk, group.expected));
    }
  }

  const alreadyAppliedGroups = new Map<
    string,
    {
      expected: (typeof plan.alreadyApplied)[number]["expected"];
      candidateIds: number[];
    }
  >();
  for (const item of plan.alreadyApplied) {
    const key = groupKey(item.expected);
    const group = alreadyAppliedGroups.get(key) ?? {
      expected: item.expected,
      candidateIds: [],
    };
    group.candidateIds.push(item.candidateId);
    alreadyAppliedGroups.set(key, group);
  }
  for (const group of alreadyAppliedGroups.values()) {
    for (const candidateIdChunk of chunk(
      group.candidateIds,
      IDS_PER_STATEMENT
    )) {
      statements.push(markApplied(candidateIdChunk, group.expected));
    }
  }

  const [first, ...rest] = statements;
  if (first) {
    await db.batch([first, ...rest]);
  }

  // 実際に反映済みになった候補を数える（書くときの条件で弾かれたものを除くため）。
  const attempted = [
    ...plan.updates.map((update) => update.candidateId),
    ...plan.alreadyApplied.map((item) => item.candidateId),
  ];
  const appliedRows = (
    await Promise.all(
      chunk(attempted, IDS_PER_STATEMENT).map((idChunk) =>
        db
          .select({ billId: billChangeCandidates.billId })
          .from(billChangeCandidates)
          .where(
            and(
              inArray(billChangeCandidates.id, idChunk),
              eq(billChangeCandidates.status, "applied")
            )
          )
      )
    )
  ).flat();
  result.applied = appliedRows.length;
  result.appliedBillIds = appliedRows.map((row) => row.billId);
  result.skipped = ids.length - result.applied - result.stale - result.invalid;
  return result;
}

/** 会期の判断待ちの候補の ID を返す（「この会期の候補を全部反映」に使う）。 */
export async function findPendingCandidateIdsBySession(
  db: Database,
  sessionId: number
): Promise<number[]> {
  const rows = await db
    .select({ id: billChangeCandidates.id })
    .from(billChangeCandidates)
    .innerJoin(bills, eq(billChangeCandidates.billId, bills.id))
    .where(
      and(
        eq(billChangeCandidates.status, "pending"),
        eq(bills.sessionId, sessionId)
      )
    );
  return rows.map((row) => row.id);
}

/**
 * 判断待ちの候補を「反映しない」にする。同じ違いは、次の取り込みから候補に出なくなる。
 * 変えた数を返す。
 */
export async function dismissChangeCandidates(
  db: Database,
  candidateIds: number[]
): Promise<number> {
  let dismissed = 0;
  for (const idChunk of chunk([...new Set(candidateIds)], IDS_PER_STATEMENT)) {
    const rows = await db
      .update(billChangeCandidates)
      .set({ status: "dismissed", resolvedAt: NOW })
      .where(
        and(
          inArray(billChangeCandidates.id, idChunk),
          eq(billChangeCandidates.status, "pending")
        )
      )
      .returning({ id: billChangeCandidates.id });
    dismissed += rows.length;
  }
  return dismissed;
}

/**
 * 「反映しない」を取り消す。その議案にほかの判断待ちの候補がなければ判断待ちに戻し、
 * あれば（その後の取り込みで新しい候補が出ていれば）、反映しないとした記録だけを消す
 * （同じ違いが、次の取り込みでまた候補に出るようになる）。
 */
export async function restoreDismissedCandidate(
  db: Database,
  candidateId: number
): Promise<"restored" | "forgotten" | "not_found"> {
  const [candidate] = await db
    .select({
      id: billChangeCandidates.id,
      billId: billChangeCandidates.billId,
    })
    .from(billChangeCandidates)
    .where(
      and(
        eq(billChangeCandidates.id, candidateId),
        eq(billChangeCandidates.status, "dismissed")
      )
    );
  if (!candidate) {
    return "not_found";
  }
  const [pending] = await db
    .select({ id: billChangeCandidates.id })
    .from(billChangeCandidates)
    .where(
      and(
        eq(billChangeCandidates.billId, candidate.billId),
        eq(billChangeCandidates.status, "pending")
      )
    );
  if (pending) {
    await db
      .delete(billChangeCandidates)
      .where(eq(billChangeCandidates.id, candidate.id));
    return "forgotten";
  }
  await db
    .update(billChangeCandidates)
    .set({ status: "pending", resolvedAt: null })
    .where(eq(billChangeCandidates.id, candidate.id));
  return "restored";
}
