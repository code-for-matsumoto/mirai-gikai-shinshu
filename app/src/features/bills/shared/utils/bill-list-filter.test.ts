import { describe, expect, it } from "vitest";
import {
  type BillListEntry,
  countBillFacets,
  filterBillEntries,
  hasActiveFilter,
  parseBillListFilter,
  toBillListQuery,
} from "./bill-list-filter.ts";

const entries: (BillListEntry & { id: number })[] = [
  { id: 1, kind: "budget", status: "pending" },
  { id: 2, kind: "ordinance", status: "pending" },
  { id: 3, kind: "ordinance", status: "adopted" },
  { id: 4, kind: "case", status: "adopted" },
  { id: 5, kind: "report", status: "reported" },
  { id: 6, kind: "opinion", status: "adopted" },
];

describe("parseBillListFilter", () => {
  it("知っている値を読む", () => {
    expect(parseBillListFilter({ kind: "budget", result: "pending" })).toEqual({
      kind: "budget",
      result: "pending",
    });
  });

  it("ない値・知らない値は、絞らない", () => {
    expect(parseBillListFilter({})).toEqual({ kind: null, result: null });
    expect(parseBillListFilter({ kind: "<script>", result: "passed" })).toEqual(
      { kind: null, result: null }
    );
  });
});

describe("filterBillEntries", () => {
  it("条件がなければ、すべてを元の順で返す", () => {
    expect(
      filterBillEntries(entries, { kind: null, result: null }).map((e) => e.id)
    ).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("種類と結果の両方に合うものだけを返す", () => {
    expect(
      filterBillEntries(entries, { kind: "ordinance", result: null }).map(
        (e) => e.id
      )
    ).toEqual([2, 3]);
    expect(
      filterBillEntries(entries, { kind: "ordinance", result: "adopted" }).map(
        (e) => e.id
      )
    ).toEqual([3]);
  });
});

describe("countBillFacets", () => {
  it("条件がなければ、全体の件数を、値の決まった順に返す。0件は出さない", () => {
    const facets = countBillFacets(entries, { kind: null, result: null });
    expect(facets.kinds.map((o) => [o.value, o.count])).toEqual([
      ["budget", 1],
      ["ordinance", 2],
      ["case", 1],
      ["opinion", 1],
      ["report", 1],
    ]);
    expect(facets.results.map((o) => [o.value, o.count])).toEqual([
      ["pending", 2],
      ["adopted", 3],
      ["reported", 1],
    ]);
  });

  it("種類の件数は結果の条件を、結果の件数は種類の条件をかけて数える", () => {
    const facets = countBillFacets(entries, {
      kind: "ordinance",
      result: "adopted",
    });
    expect(facets.kinds.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["ordinance", 1, true],
      ["case", 1, false],
      ["opinion", 1, false],
    ]);
    expect(facets.results.map((o) => [o.value, o.count, o.selected])).toEqual([
      ["pending", 1, false],
      ["adopted", 1, true],
    ]);
  });

  it("選んでいるものは、0件でも出す", () => {
    const facets = countBillFacets(entries, {
      kind: "budget",
      result: "rejected",
    });
    expect(facets.results.find((o) => o.value === "rejected")).toEqual({
      value: "rejected",
      count: 0,
      selected: true,
    });
  });
});

describe("hasActiveFilter・toBillListQuery", () => {
  it("条件のあるものだけをクエリにする", () => {
    expect(hasActiveFilter({ kind: null, result: null })).toBe(false);
    expect(toBillListQuery({ kind: null, result: null })).toEqual({});
    expect(hasActiveFilter({ kind: "case", result: null })).toBe(true);
    expect(toBillListQuery({ kind: "case", result: "adopted" })).toEqual({
      kind: "case",
      result: "adopted",
    });
  });
});
