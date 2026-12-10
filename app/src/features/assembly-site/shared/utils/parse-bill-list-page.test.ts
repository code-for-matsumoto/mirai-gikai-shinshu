import { describe, expect, it } from "vitest";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import type { ParsedBill } from "../types/assembly-site-pages.ts";
import { readFixture } from "./fixtures/read-fixture.ts";
import { parseBillListPage } from "./parse-bill-list-page.ts";

function read(name: string): ParsedBill[] {
  const result = parseBillListPage(readFixture(name));
  if (!result.ok)
    throw new Error(`${result.error.kind}: ${result.error.where}`);
  return result.value;
}

function byNumber(bills: ParsedBill[], numberText: string): ParsedBill {
  const bill = bills.find(
    (candidate) =>
      formatBillNumber({
        series: candidate.numberSeries,
        number: candidate.number,
      }) === numberText
  );
  if (!bill) throw new Error(`${numberText} がない`);
  return bill;
}

const R0811 = { kind: "regular", year: 2026, month: 11 } as const;
const R0809 = { kind: "regular", year: 2026, month: 9 } as const;
const R0806 = { kind: "regular", year: 2026, month: 6 } as const;

describe("parseBillListPage: 知事提出議案", () => {
  it("令和8年11月定例会: 上程日と、表の上の一文の議決を読む。採決前は結果なし", () => {
    const bills = read("r0811-governor.html");
    expect(
      bills.map((bill) =>
        formatBillNumber({ series: bill.numberSeries, number: bill.number })
      )
    ).toEqual([
      "第35号",
      "第1号",
      "第2号",
      "第3号",
      "第4号",
      "第5号",
      "報第8号",
    ]);
    expect(byNumber(bills, "第35号")).toEqual({
      term: R0811,
      numberSeries: "governor",
      number: 35,
      title: "収用委員会委員及び収用委員会予備委員の選任について",
      submittingCommittee: null,
      introducedOn: "2026-12-01",
      decidedOn: "2026-12-04",
      result: "consented",
    });
    expect(byNumber(bills, "第1号")).toMatchObject({
      title: "令和８年度長野県一般会計補正予算（第３号）案",
      introducedOn: "2026-11-26",
      decidedOn: null,
      result: null,
    });
    expect(byNumber(bills, "報第8号")).toMatchObject({
      numberSeries: "report",
      introducedOn: "2026-11-26",
      result: null,
    });
  });

  it("令和8年9月定例会: 可決・継続審査・同意を、表ごとに読み分ける", () => {
    const bills = read("r0809-governor.html");
    expect(byNumber(bills, "第1号")).toMatchObject({
      term: R0809,
      introducedOn: "2026-09-24",
      decidedOn: "2026-10-14",
      result: "passed",
    });
    expect(byNumber(bills, "第14号")).toMatchObject({
      title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
      decidedOn: "2026-10-14",
      result: "continued",
    });
    expect(byNumber(bills, "第16号")).toMatchObject({
      introducedOn: "2026-09-29",
      decidedOn: "2026-10-06",
      result: "consented",
    });
    expect(byNumber(bills, "報第1号")).toMatchObject({
      decidedOn: null,
      result: null,
    });
  });

  it("令和8年6月定例会: 一部の報告だけを承認したときは、その報告にだけ結果を付ける", () => {
    const bills = read("r0806-governor.html");
    expect(byNumber(bills, "第1号")).toMatchObject({
      term: R0806,
      introducedOn: "2026-06-18",
      decidedOn: "2026-07-03",
      result: "passed",
    });
    expect(byNumber(bills, "第28号")).toMatchObject({
      introducedOn: "2026-06-23",
      decidedOn: "2026-06-26",
      result: "consented",
    });
    for (const numberText of ["報第1号", "報第2号", "報第3号"]) {
      expect(byNumber(bills, numberText)).toMatchObject({
        decidedOn: "2026-07-03",
        result: "approved",
      });
    }
    expect(byNumber(bills, "報第19号")).toMatchObject({
      introducedOn: "2026-06-18",
      decidedOn: null,
      result: null,
    });
  });

  it("前の会期の議案は、見出し「令和7年9月定例会提出分」の会期の議案として読む", () => {
    const bills = read("r0711-governor.html");
    expect(byNumber(bills, "第46号").term).toEqual({
      kind: "regular",
      year: 2025,
      month: 11,
    });
    expect(byNumber(bills, "第24号")).toMatchObject({
      term: { kind: "regular", year: 2025, month: 9 },
      introducedOn: "2025-09-25",
      decidedOn: "2025-12-12",
      result: "passed_as_is_and_certified",
    });
  });
});

describe("parseBillListPage: 議員提出議案・委員会提出議案", () => {
  it("令和8年11月定例会: 議決年月日と議決結果の列を読む", () => {
    const bills = read("r0811-member.html");
    expect(bills).toHaveLength(5);
    expect(bills[0]).toEqual({
      term: R0811,
      numberSeries: "member",
      number: 1,
      title:
        "地方公共団体における情報セキュリティ対策への支援強化を求める意見書（案）",
      submittingCommittee: null,
      introducedOn: null,
      decidedOn: "2026-12-04",
      result: "passed_as_is",
    });
  });

  it("令和8年9月定例会: 委員会提出議案の提出委員会を読む", () => {
    const bills = read("r0809-committee.html");
    expect(
      bills.map((bill) => [
        bill.number,
        bill.submittingCommittee,
        bill.decidedOn,
      ])
    ).toEqual([
      [1, "少子化・人口減少対策調査特別委員会", "2026-10-06"],
      [2, "農政林務委員会", "2026-10-14"],
      [3, "農政林務委員会", "2026-10-14"],
    ]);
    expect(bills.every((bill) => bill.numberSeries === "committee")).toBe(true);
  });

  it("令和8年9月・6月定例会の議員提出議案を読む", () => {
    const september = read("r0809-member.html");
    expect(september.at(-1)).toMatchObject({
      term: R0809,
      number: 16,
      decidedOn: "2026-10-06",
      result: "passed_as_is",
    });
    const june = read("r0806-member.html");
    expect(june[0]).toMatchObject({
      term: R0806,
      title: "更生保護活動への支援の強化を求める意見書（案）",
      decidedOn: "2026-06-26",
      result: "passed_as_is",
    });
  });
});

describe("parseBillListPage: 読めないとき", () => {
  const header =
    "<h1>議員提出議案</h1><table><tr><th>議案番号</th><th>件名</th><th>議決年月日</th><th>議決結果</th></tr>";

  it("表はあるが行がなければ、0件として返す", () => {
    expect(parseBillListPage(`${header}</table>`)).toEqual({
      ok: true,
      value: [],
    });
  });

  it("番号と件名の列のある表がなければ、読めなかったとして返す", () => {
    const result = parseBillListPage(
      "<h1>議員提出議案</h1><table><tr><td>準備中</td></tr></table>"
    );
    expect(!result.ok && result.error.kind).toBe("table_not_found");
  });

  it("番号の形が違う行があれば、読めなかったとして返す（黙って飛ばさない）", () => {
    const result = parseBillListPage(
      `${header}<tr><td>議案1</td><td>意見書（案）</td><td></td><td></td></tr></table>`
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "unreadable_row",
        where: "議案1 意見書（案）",
        message: "議案の番号か件名を読めない",
      },
    });
  });

  it("知らない議決結果の語があれば、読めなかったとして返す", () => {
    const result = parseBillListPage(
      `${header}<tr><td>議第1号</td><td>意見書（案）</td><td>令和8年12月4日</td><td>一部可決</td></tr></table>`
    );
    expect(!result.ok && result.error.kind).toBe("unknown_result");
  });

  it("日付を読めない行があれば、読めなかったとして返す", () => {
    const result = parseBillListPage(
      `${header}<tr><td>議第1号</td><td>意見書（案）</td><td>12月4日</td><td>原案可決</td></tr></table>`
    );
    expect(!result.ok && result.error.kind).toBe("unreadable_row");
  });
});
