import { describe, expect, it } from "vitest";
import {
  containsPetitionerMarker,
  PETITIONER_MARKER,
  withPetitionerMarker,
} from "./fixtures/petitioner-marker.ts";
import { readFixture } from "./fixtures/read-fixture.ts";
import { parsePetitionListPage } from "./parse-petition-list-page.ts";

describe("parsePetitionListPage", () => {
  it("令和8年6月定例会: 請願と陳情、前の会期に付託された分を読み、結果が決まった日を付ける", () => {
    const result = parsePetitionListPage(readFixture("r0806-petitions.html"));
    expect(result).toEqual({
      ok: true,
      value: {
        term: { kind: "regular", year: 2026, month: 6 },
        petitions: [
          {
            term: null,
            kind: "seigan",
            number: 16,
            title: "長野県の地域農業振興に関することについて",
            result: "adopted",
            decidedOn: "2026-07-03",
          },
          {
            term: null,
            kind: "seigan",
            number: 17,
            title:
              "さらなる少人数学級推進と教職員定数改善のための教育予算確保と義務教育費国庫負担制度の堅持・拡充を求める意見書提出について",
            result: "adopted",
            decidedOn: "2026-07-03",
          },
          {
            term: null,
            kind: "chinjo",
            number: 740,
            title: "熊を含む野生動物との共生を目指す政策の実施について",
            result: "continued",
            decidedOn: "2026-07-03",
          },
          {
            term: null,
            kind: "chinjo",
            number: 741,
            title: "農業農村整備の推進について",
            result: "adopted",
            decidedOn: "2026-07-03",
          },
          {
            term: null,
            kind: "chinjo",
            number: 742,
            title: "地域鉄道安全性向上事業費補助金の拡充について",
            result: "continued",
            decidedOn: "2026-07-03",
          },
          {
            term: { kind: "regular", year: 2023, month: 6 },
            kind: "chinjo",
            number: 16,
            title: "景観計画策定に要する経費に対する補助制度の創設について",
            result: "adopted",
            decidedOn: "2026-07-03",
          },
          {
            term: { kind: "regular", year: 2025, month: 9 },
            kind: "chinjo",
            number: 525,
            title: "地域鉄道安全性向上事業費補助金の拡充について",
            result: "withdrawn",
            decidedOn: "2026-06-26",
          },
          {
            term: { kind: "regular", year: 2025, month: 9 },
            kind: "chinjo",
            number: 526,
            title: "福祉医療費給付事業における県補助対象の拡大について",
            result: "withdrawn",
            decidedOn: "2026-06-26",
          },
          {
            term: { kind: "regular", year: 2025, month: 9 },
            kind: "chinjo",
            number: 532,
            title: "中小企業融資制度に係る市町村負担軽減の支援について",
            result: "withdrawn",
            decidedOn: "2026-06-26",
          },
        ],
      },
    });
  });

  it("令和8年11月定例会（審査中）: 結果の欄が空なら審査中、請願がない一文があっても読める", () => {
    const result = parsePetitionListPage(readFixture("r0811-petitions.html"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.term).toEqual({
      kind: "regular",
      year: 2026,
      month: 11,
    });
    const pending = result.value.petitions.filter((item) => item.term === null);
    expect(pending.map((item) => item.number)).toEqual([806, 807, 808]);
    expect(pending.every((item) => item.result === null)).toBe(true);
    expect(pending.every((item) => item.decidedOn === null)).toBe(true);
    const withdrawn = result.value.petitions.filter(
      (item) => item.term !== null
    );
    expect(withdrawn[0]).toEqual({
      term: { kind: "regular", year: 2025, month: 11 },
      kind: "chinjo",
      number: 623,
      title: "小規模小中学校への教育支援について",
      result: "withdrawn",
      decidedOn: "2026-12-04",
    });
  });

  it("令和8年9月定例会: 番号の前の空白や、セルの中の段落があっても読む", () => {
    const result = parsePetitionListPage(readFixture("r0809-petitions.html"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.petitions.map((item) => `${item.kind}:${item.number}`)
    ).toEqual([
      "seigan:18",
      "chinjo:757",
      "chinjo:758",
      "chinjo:759",
      "chinjo:343",
      "chinjo:517",
      "chinjo:543",
      "chinjo:544",
      "chinjo:742",
      "chinjo:746",
    ]);
  });

  it("請願・陳情が1件もないページは、0件として読む", () => {
    const result = parsePetitionListPage(
      "<h1>請願・陳情（令和9年2月定例会）</h1><h2>請願</h2><p>令和8年12月2日から令和9年2月20日午後5時までに受け付けた請願はありません。</p>"
    );
    expect(result).toEqual({
      ok: true,
      value: { term: { kind: "regular", year: 2027, month: 2 }, petitions: [] },
    });
  });

  it("表がなく「ありません」の一文もなければ、読めなかったとして返す", () => {
    const result = parsePetitionListPage(
      "<h1>請願・陳情（令和9年2月定例会）</h1><p>準備中です</p>"
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.kind).toBe("table_not_found");
  });

  it("知らない審査結果の語は、読めなかったとして返す", () => {
    const result = parsePetitionListPage(
      "<h1>請願・陳情（令和9年2月定例会）</h1><table><tr><th>受理番号</th><th>件名</th><th>審査結果</th></tr><tr><td>陳第1号</td><td>見本の件名について</td><td>みなし採択</td></tr></table>"
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "unknown_result",
        where: "1つ目の表の1行目（審査結果の列）",
        message: "知らない審査結果の語がある",
      },
    });
  });
});

describe("parsePetitionListPage と請願者の名前・住所", () => {
  it("措置の節の請願者の欄は読まない（結果のどこにも出ない）", () => {
    for (const name of [
      "r0806-petitions.html",
      "r0809-petitions.html",
      "r0811-petitions.html",
    ]) {
      const html = withPetitionerMarker(readFixture(name));
      const result = parsePetitionListPage(html);
      expect(result.ok).toBe(true);
      expect(containsPetitionerMarker(JSON.stringify(result))).toBe(false);
    }
    // 目印が、置き換えたあとの HTML に入っていること（確かめ方の確かめ）。
    expect(withPetitionerMarker(readFixture("r0806-petitions.html"))).toContain(
      PETITIONER_MARKER
    );
  });

  it("表に請願者の列があっても、その列は読まない", () => {
    const html = `<h1>請願・陳情（令和9年2月定例会）</h1><h2>陳情</h2>
      <p>令和8年12月2日から令和9年2月20日午後5時までに受け付けた陳情・令和9年3月10日決定</p>
      <table>
        <tr><th>受理番号</th><th>陳情者</th><th>件名</th><th>紹介議員</th><th>審査結果</th></tr>
        <tr><td>陳第1号</td><td>${PETITIONER_MARKER}</td><td>見本の村道の整備について</td><td>${PETITIONER_MARKER}</td><td>採択</td></tr>
      </table>`;
    const result = parsePetitionListPage(html);
    expect(result).toEqual({
      ok: true,
      value: {
        term: { kind: "regular", year: 2027, month: 2 },
        petitions: [
          {
            term: null,
            kind: "chinjo",
            number: 1,
            title: "見本の村道の整備について",
            result: "adopted",
            decidedOn: "2027-03-10",
          },
        ],
      },
    });
    expect(containsPetitionerMarker(JSON.stringify(result))).toBe(false);
  });

  it("読めなかった行の「どこで」には、行の文字（請願者の欄を含む）を入れない", () => {
    const rows = [
      // 受理番号の列が読めない行
      `<tr><td>${PETITIONER_MARKER}</td><td>${PETITIONER_MARKER}</td><td>見本の件名について</td><td>採択</td></tr>`,
      // 件名が空の行
      `<tr><td>陳第2号</td><td>${PETITIONER_MARKER}</td><td></td><td>採択</td></tr>`,
      // 審査結果の語が知らないもの
      `<tr><td>陳第3号</td><td>${PETITIONER_MARKER}</td><td>見本の件名について</td><td>${PETITIONER_MARKER}</td></tr>`,
    ];
    for (const row of rows) {
      const result = parsePetitionListPage(
        `<h1>請願・陳情（令和9年2月定例会）</h1><table><tr><th>受理番号</th><th>陳情者</th><th>件名</th><th>審査結果</th></tr>${row}</table>`
      );
      expect(result.ok).toBe(false);
      expect(containsPetitionerMarker(JSON.stringify(result))).toBe(false);
      expect(!result.ok && result.error.where).toMatch(
        /^1つ目の表の1行目（.+の列）$/
      );
    }
  });

  it("大見出しが読めないときも、ページの文字を「どこで」に入れない", () => {
    const result = parsePetitionListPage(`<h1>${PETITIONER_MARKER}</h1>`);
    expect(result.ok).toBe(false);
    expect(containsPetitionerMarker(JSON.stringify(result))).toBe(false);
  });
});
