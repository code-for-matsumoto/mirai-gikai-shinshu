import { describe, expect, it } from "vitest";
import {
  type BillPathSource,
  getPublicPathsForBill,
  getPublicPathsForBills,
  getPublicPathsForSession,
} from "./public-bill-paths.ts";

const SESSION = {
  id: 3,
  kind: "regular" as const,
  year: 2026,
  month: 11,
};

function source(id: number): BillPathSource {
  return {
    bill: { id, numberSeries: "governor", number: id },
    session: SESSION,
  };
}

describe("getPublicPathsForBill", () => {
  it("議案の一覧が載るトップページを含む", () => {
    expect(getPublicPathsForBill(source(1))).toContain("/");
  });
});

describe("getPublicPathsForBills", () => {
  it("複数の議案のパスを、重ならないようにまとめる", () => {
    const paths = getPublicPathsForBills([source(1), source(2), source(3)]);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/");
  });

  it("議案がなければ空", () => {
    expect(getPublicPathsForBills([])).toEqual([]);
  });
});

describe("getPublicPathsForSession", () => {
  it("トップページを含む", () => {
    expect(getPublicPathsForSession(SESSION)).toContain("/");
  });
});
