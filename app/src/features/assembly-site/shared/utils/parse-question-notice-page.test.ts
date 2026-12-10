import { describe, expect, it } from "vitest";
import { readFixture } from "./fixtures/read-fixture.ts";
import { parseQuestionNoticePage } from "./parse-question-notice-page.ts";

/** 表と項目の節だけの、小さな発言通告のページ。 */
function page({
  heading = "発言通告（令和8年11月定例会）",
  speakersHeading = "発言通告者（一般質問・質疑）",
  caption = "<p>12月1日（火曜日）</p>",
  rows = '<tr><td>1</td><td><a href="#a1">見本　太郎（みほん　たろう）</a></td><td>見本会</td><td>15</td></tr>',
  topics = '<h4><a id="a1">&nbsp;</a>見本　太郎（みほん　たろう）（見本会）</h4><ul><li>見本の項目について</li></ul>',
}: {
  heading?: string;
  speakersHeading?: string;
  caption?: string;
  rows?: string;
  topics?: string;
} = {}): string {
  return `<h1>発言通告</h1><h2>${heading}</h2>
<h3>${speakersHeading}</h3>
<table><caption>${caption}</caption><tbody>
<tr><th>発言順位</th><th>氏名（ふりがな）</th><th>所属党派</th><th>発言割当時間（分）</th></tr>
${rows}
</tbody></table>
<h3>質問・質疑予定項目</h3>
${topics}
<p><a href="#top">このページのトップへ</a></p>
<ul><li>知事提出議案（令和8年11月定例会）</li></ul>`;
}

describe("parseQuestionNoticePage", () => {
  it("令和8年11月定例会: 日ごとの表の発言者と、質問の項目を組み合わせる", () => {
    const result = parseQuestionNoticePage(readFixture("r0811-questions.html"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.term).toEqual({
      kind: "regular",
      year: 2026,
      month: 11,
    });
    expect(result.value.entries).toEqual([
      {
        kind: "general",
        speakingOn: "2026-12-01",
        speakingOrder: 1,
        speakerName: "丸山 寿子",
        speakerKana: "まるやま としこ",
        factionLabel: "改革信",
        topics: ["海外駐在員の配置について", "フィリピン市場の開拓について"],
      },
      {
        kind: "general",
        speakingOn: "2026-12-01",
        speakingOrder: 2,
        speakerName: "小山 仁志",
        speakerKana: "こやま ひとし",
        factionLabel: "新政団",
        topics: [
          "子どものAI・SNSの適正利用と情報モラル・メディアリテラシー教育の充実について",
        ],
      },
      {
        kind: "general",
        speakingOn: "2026-12-01",
        speakingOrder: 3,
        speakerName: "西沢 正隆",
        speakerKana: "にしざわ まさたか",
        factionLabel: "自民党",
        topics: [
          "サイバーセキュリティ対策について",
          "防災庁の発足を契機とした防災対策について",
          "「信州やまなみ全障スポ」の開催に向けた取組について",
        ],
      },
      {
        kind: "general",
        speakingOn: "2026-12-04",
        speakingOrder: 30,
        speakerName: "グレート無茶",
        speakerKana: "グレートむちゃ",
        factionLabel: "新政団",
        topics: [
          "中東情勢物価高騰対応中小企業等特別支援事業について",
          "AXの推進と情報セキュリティ強化について",
          "そばを活用した地域振興について",
        ],
      },
      {
        kind: "general",
        speakingOn: "2026-12-04",
        speakingOrder: 31,
        speakerName: "青木 崇",
        speakerKana: "あおき たかし",
        factionLabel: "自民党",
        topics: ["海外との関係強化について", "上高地の諸課題について"],
      },
    ]);
  });

  it("令和8年9月定例会: 代表質問と一般質問を分け、発言順位は種類ごとに読む", () => {
    const result = parseQuestionNoticePage(readFixture("r0809-questions.html"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(
      result.value.entries.map((entry) => ({
        kind: entry.kind,
        speakingOn: entry.speakingOn,
        speakingOrder: entry.speakingOrder,
        speakerName: entry.speakerName,
        topics: entry.topics.length,
      }))
    ).toEqual([
      {
        kind: "representative",
        speakingOn: "2026-09-29",
        speakingOrder: 1,
        speakerName: "佐々木 祥二",
        topics: 17,
      },
      {
        kind: "representative",
        speakingOn: "2026-09-30",
        speakingOrder: 3,
        speakerName: "小山 仁志",
        topics: 11,
      },
      {
        kind: "general",
        speakingOn: "2026-10-01",
        speakingOrder: 1,
        speakerName: "清水 純子",
        topics: 2,
      },
      {
        kind: "general",
        speakingOn: "2026-10-01",
        speakingOrder: 2,
        speakerName: "小林 陽子",
        topics: 4,
      },
    ]);
  });

  it("ページの終わりの案内やサイトのリストを、質問の項目にしない", () => {
    const result = parseQuestionNoticePage(page());
    expect(result.ok && result.value.entries[0].topics).toEqual([
      "見本の項目について",
    ]);
  });

  it("会期の月より前の月の日付は、翌年にする", () => {
    const result = parseQuestionNoticePage(
      page({ caption: "<p>1月8日（金曜日）</p>" })
    );
    expect(result.ok && result.value.entries[0].speakingOn).toBe("2027-01-08");
  });

  it("所属党派が空なら null", () => {
    const result = parseQuestionNoticePage(
      page({
        rows: "<tr><td>1</td><td>見本　太郎（みほん　たろう）</td><td></td><td>15</td></tr>",
      })
    );
    expect(result.ok && result.value.entries[0].factionLabel).toBeNull();
  });

  it("項目の節の並びが表と違っても、氏名で組み合わせる", () => {
    const result = parseQuestionNoticePage(
      page({
        rows: `<tr><td>1</td><td>見本　太郎（みほん　たろう）</td><td>見本会</td><td>15</td></tr>
<tr><td>2</td><td>例山　花子（れいやま　はなこ）</td><td>例示ク</td><td>10</td></tr>`,
        topics: `<h4>例山　花子（れいやま　はなこ）（例示ク）</h4><ul><li>花子の項目</li></ul>
<h4>見本　太郎（みほん　たろう）（見本会）</h4><ul><li>太郎の項目</li></ul>`,
      })
    );
    expect(
      result.ok &&
        result.value.entries.map((entry) => [entry.speakerName, entry.topics])
    ).toEqual([
      ["見本 太郎", ["太郎の項目"]],
      ["例山 花子", ["花子の項目"]],
    ]);
  });

  it("見出しが発言通告の形でなければ、読めない", () => {
    const result = parseQuestionNoticePage(page({ heading: "お知らせ" }));
    expect(result.ok || result.error.kind).toBe("heading_not_found");
  });

  it("発言通告者の見出しの種類を読めなければ、読めない", () => {
    const result = parseQuestionNoticePage(
      page({ speakersHeading: "発言通告者（緊急質問）" })
    );
    expect(result.ok || result.error.kind).toBe("heading_not_found");
  });

  it("表の日付を読めなければ、読めない", () => {
    const result = parseQuestionNoticePage(page({ caption: "" }));
    expect(result.ok || result.error).toMatchObject({
      kind: "unreadable_row",
      message: "表の日付を読めない",
    });
  });

  it("氏名の欄が「氏名（ふりがな）」の形でなければ、読めない", () => {
    const result = parseQuestionNoticePage(
      page({
        rows: "<tr><td>1</td><td>見本　太郎</td><td>見本会</td><td>15</td></tr>",
      })
    );
    expect(result.ok || result.error.kind).toBe("unreadable_row");
  });

  it("表にいて項目の節にいない発言者がいれば、読めない（黙って捨てない）", () => {
    const result = parseQuestionNoticePage(
      page({
        topics:
          "<h4>例山　花子（れいやま　はなこ）（例示ク）</h4><ul><li>花子の項目</li></ul>",
      })
    );
    expect(result.ok || result.error).toMatchObject({
      kind: "unreadable_row",
      where: "見本 太郎",
    });
  });

  it("項目の節にいて表にいない発言者がいれば、読めない", () => {
    const result = parseQuestionNoticePage(
      page({
        topics: `<h4>見本　太郎（みほん　たろう）（見本会）</h4><ul><li>太郎の項目</li></ul>
<h4>例山　花子（れいやま　はなこ）（例示ク）</h4><ul><li>花子の項目</li></ul>`,
      })
    );
    expect(result.ok || result.error).toMatchObject({
      kind: "unreadable_row",
      where: "例山 花子",
    });
  });

  it("質問の項目がリストでなくなっていたら、読めない", () => {
    const result = parseQuestionNoticePage(
      page({
        topics:
          "<h4>見本　太郎（みほん　たろう）（見本会）</h4><p>太郎の項目</p>",
      })
    );
    expect(result.ok || result.error.kind).toBe("unreadable_row");
  });

  it("同じ種類で同じ発言順位が2つあれば、読めない", () => {
    const result = parseQuestionNoticePage(
      page({
        rows: `<tr><td>1</td><td>見本　太郎（みほん　たろう）</td><td>見本会</td><td>15</td></tr>
<tr><td>1</td><td>例山　花子（れいやま　はなこ）</td><td>例示ク</td><td>10</td></tr>`,
        topics: `<h4>見本　太郎（みほん　たろう）（見本会）</h4><ul><li>太郎の項目</li></ul>
<h4>例山　花子（れいやま　はなこ）（例示ク）</h4><ul><li>花子の項目</li></ul>`,
      })
    );
    expect(result.ok || result.error.message).toBe(
      "同じ種類の質問に、同じ発言順位が2つある"
    );
  });

  it("発言通告者の表がなければ、読めない", () => {
    const result = parseQuestionNoticePage(
      "<h2>発言通告（令和8年11月定例会）</h2><p>準備中です</p>"
    );
    expect(result.ok || result.error.kind).toBe("table_not_found");
  });
});
