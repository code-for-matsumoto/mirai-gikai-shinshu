import { describe, expect, it } from "vitest";
import { classifyBillKind } from "./classify-bill-kind.ts";

describe("classifyBillKind", () => {
  it.each([
    ["令和８年度長野県一般会計補正予算（第３号）案", "budget"],
    ["令和８年度長野県一般会計予算案", "budget"],
    ["一般職の職員の給与に関する条例の一部を改正する条例案", "ordinance"],
    ["長野県収入証紙条例を廃止する等の条例案", "ordinance"],
    ["長野県人権尊重の社会づくり条例案", "ordinance"],
    ["指定管理者の指定について", "case"],
    ["一般国道158号道路改築工事（狸平）請負契約の締結について", "case"],
    [
      "消防防災ヘリコプターリース機の未払賃料等請求事件等に係る和解について",
      "case",
    ],
    ["交通事故に係る損害賠償について", "case"],
    ["権利の放棄について", "case"],
    ["ロータリ除雪車の購入について", "case"],
    ["「道路事業施行に伴う市町村の負担について」の変更について", "case"],
    ["当せん金付証票の発売額について", "case"],
    ["公安委員会委員の選任について", "personnel"],
    ["収用委員会委員及び収用委員会予備委員の選任について", "personnel"],
    ["令和７年度長野県一般会計及び特別会計の決算の認定について", "accounts"],
    [
      "令和７年度長野県企業特別会計剰余金の処分及び決算の認定について",
      "accounts",
    ],
    ["交通事故に係る損害賠償の専決処分報告", "report"],
    ["令和７年度長野県一般会計予算の繰越しについて報告", "report"],
    ["国土強靱化等に資する道路整備の更なる推進を求める意見書（案）", "opinion"],
    [
      "障がい者の就労機会拡大に向けた支援制度の充実を求める意見書(案)",
      "opinion",
    ],
    ["地方財政の充実・強化を求める意見書（案）", "opinion"],
    [
      "北朝鮮による日本人拉致問題の解決に向けた機運の醸成に関する決議（案）",
      "resolution",
    ],
    ["長野県議会会議規則の一部を改正する規則（案）", "rule"],
  ] as const)("「%s」は %s", (title, kind) => {
    expect(classifyBillKind(title)).toBe(kind);
  });

  it("当てはまる規則がなければ、不明にする", () => {
    expect(classifyBillKind("高等学校の統合について")).toBe("unknown");
    expect(classifyBillKind("長野県道路公社の解散について")).toBe("unknown");
    expect(classifyBillKind("")).toBe("unknown");
  });
});
