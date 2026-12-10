import { BILL_STATUSES, type BillStatus } from "../types/bill-status-values.ts";
import { BILL_KINDS, type BillKind } from "../types/bill-values.ts";

/**
 * 会期のページの議案の一覧を、種類（`?kind=`）と結果（`?result=`）で絞る。
 * 絞り込みは URL のクエリで行い、JavaScript がなくても動くようにする。
 * クエリの名前を変えたら、void.config.ts の routing.revalidateQueryAllowlist も直す。
 */
export const BILL_LIST_QUERY_KEYS = ["kind", "result"] as const;

export type BillListFilter = {
  kind: BillKind | null;
  result: BillStatus | null;
};

export type BillListEntry = { kind: BillKind; status: BillStatus };

export type FacetOption<T extends string> = {
  value: T;
  count: number;
  selected: boolean;
};

export type BillListFacets = {
  kinds: FacetOption<BillKind>[];
  results: FacetOption<BillStatus>[];
};

function pickOne<T extends string>(
  values: readonly T[],
  raw: string | undefined
): T | null {
  return values.find((value) => value === raw) ?? null;
}

/** クエリを絞り込みの条件にする。知らない値は無視する（絞らない）。 */
export function parseBillListFilter(query: {
  kind?: string;
  result?: string;
}): BillListFilter {
  return {
    kind: pickOne(BILL_KINDS, query.kind),
    result: pickOne(BILL_STATUSES, query.result),
  };
}

function matchesKind(entry: BillListEntry, kind: BillKind | null): boolean {
  return kind === null || entry.kind === kind;
}

function matchesResult(
  entry: BillListEntry,
  result: BillStatus | null
): boolean {
  return result === null || entry.status === result;
}

/** 条件に合う議案だけを、元の順のまま返す。 */
export function filterBillEntries<T extends BillListEntry>(
  entries: readonly T[],
  filter: BillListFilter
): T[] {
  return entries.filter(
    (entry) =>
      matchesKind(entry, filter.kind) && matchesResult(entry, filter.result)
  );
}

function countOptions<T extends string>(
  values: readonly T[],
  pick: (entry: BillListEntry) => T,
  entries: readonly BillListEntry[],
  selected: T | null
): FacetOption<T>[] {
  return values
    .map((value) => ({
      value,
      count: entries.filter((entry) => pick(entry) === value).length,
      selected: value === selected,
    }))
    .filter((option) => option.count > 0 || option.selected);
}

/**
 * 絞り込みの選択肢と件数。種類の件数は、結果の条件をかけた上で数える
 * （結果の件数は、種類の条件をかけた上で数える）。選ぶと何件になるかが分かるように。
 * 0件の選択肢は出さない（選んでいるものは0件でも出す）。
 */
export function countBillFacets(
  entries: readonly BillListEntry[],
  filter: BillListFilter
): BillListFacets {
  return {
    kinds: countOptions(
      BILL_KINDS,
      (entry) => entry.kind,
      entries.filter((entry) => matchesResult(entry, filter.result)),
      filter.kind
    ),
    results: countOptions(
      BILL_STATUSES,
      (entry) => entry.status,
      entries.filter((entry) => matchesKind(entry, filter.kind)),
      filter.result
    ),
  };
}

export function hasActiveFilter(filter: BillListFilter): boolean {
  return filter.kind !== null || filter.result !== null;
}

/** 絞り込みの条件をクエリにする。条件のないものは書かない。 */
export function toBillListQuery(
  filter: BillListFilter
): Partial<Record<(typeof BILL_LIST_QUERY_KEYS)[number], string>> {
  const query: Partial<Record<(typeof BILL_LIST_QUERY_KEYS)[number], string>> =
    {};
  if (filter.kind !== null) {
    query.kind = filter.kind;
  }
  if (filter.result !== null) {
    query.result = filter.result;
  }
  return query;
}
