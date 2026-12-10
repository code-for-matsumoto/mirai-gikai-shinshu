import { describe, expect, it } from "vitest";
import {
  type BillPathSource,
  getPublicBillPath,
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
  it("トップ・更新情報のフィード・会期の一覧・会期のページ・議案の詳細と、その共有用の画像を返す", () => {
    expect(getPublicPathsForBill(source(1))).toEqual([
      "/",
      "/feed.xml",
      "/sessions",
      "/sessions/2026-11-regular",
      "/sessions/2026-11-regular/bills/governor-1",
      "/og/sessions/2026-11-regular/bills/governor-1",
    ]);
  });

  it("テーマが付いていれば、テーマの一覧とそのテーマのページも返す", () => {
    expect(
      getPublicPathsForBill({
        ...source(1),
        themeSlugs: ["childcare", "education"],
      }).slice(6)
    ).toEqual(["/themes", "/themes/childcare", "/themes/education"]);
  });

  it("議案の番号の区分ごとに、詳細のパスが変わる", () => {
    expect(
      getPublicBillPath({
        bill: { id: 9, numberSeries: "member", number: 3 },
        session: SESSION,
      })
    ).toBe("/sessions/2026-11-regular/bills/member-3");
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
  it("トップ・更新情報のフィード・会期の一覧・会期のページと、会期の共有用の画像を返す", () => {
    expect(getPublicPathsForSession(SESSION)).toEqual([
      "/",
      "/feed.xml",
      "/sessions",
      "/sessions/2026-11-regular",
      "/og/sessions/2026-11-regular",
    ]);
  });
});
