import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BILL_ONLY_CHECKLIST_NUMBERS,
  BILL_ONLY_PUBLISH_CHECKLIST,
  BUDGET_CHECKLIST_NUMBERS,
  BUDGET_PUBLISH_CHECKLIST,
  INTERVIEW_REPORT_CHECKLIST_NUMBERS,
  INTERVIEW_REPORT_ONLY_CHECKLIST,
  INTERVIEW_REPORT_PUBLISH_CHECKLIST,
  PETITION_CHECKLIST_NUMBERS,
  PETITION_PUBLISH_CHECKLIST,
  PUBLISH_CHECKLIST,
  QUESTION_NOTICE_CHECKLIST_NUMBERS,
  QUESTION_NOTICE_PUBLISH_CHECKLIST,
  QUESTION_SUMMARY_CHECKLIST_NUMBERS,
  QUESTION_SUMMARY_PUBLISH_CHECKLIST,
} from "./publish-checklist.ts";

const DOC_PATH = join(
  import.meta.dirname,
  "../../../../../../docs/shinshu/publish-checklist.md"
);

/** 文書の「一覧」の表から、番号・分類・項目の文を読む。 */
function readDocumentItems(): {
  number: number;
  category: string;
  text: string;
}[] {
  const markdown = readFileSync(DOC_PATH, "utf8");
  const section = markdown.split("## 一覧")[1]?.split("\n### ")[0] ?? "";
  return section
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter((cells) => /^\d+$/.test(cells[1] ?? ""))
    .map((cells) => ({
      number: Number(cells[1]),
      category: cells[2],
      text: cells[3],
    }));
}

/** 文書の節（「### 見出し」）に書いてある「項目 1・3・5 だけ」の番号を読む。 */
function readDocumentSectionNumbers(heading: string): number[] {
  const markdown = readFileSync(DOC_PATH, "utf8");
  const section = markdown.split(`### ${heading}`)[1]?.split(/\n##+ /)[0] ?? "";
  const match = section.match(/項目\s*([\d・]+)\s*だけ/);
  return match ? match[1].split("・").map(Number) : [];
}

/** 文書の「解説のない議案を公開するとき」に書いてある項目の番号を読む。 */
function readDocumentBillOnlyNumbers(): number[] {
  return readDocumentSectionNumbers("解説のない議案を公開するとき");
}

describe("PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の一覧と同じ文", () => {
    expect(
      PUBLISH_CHECKLIST.map(({ number, category, text }) => ({
        number,
        category,
        text,
      }))
    ).toEqual(readDocumentItems());
  });

  it("番号は1から順に並ぶ", () => {
    expect(PUBLISH_CHECKLIST.map((item) => item.number)).toEqual(
      PUBLISH_CHECKLIST.map((_, index) => index + 1)
    );
  });
});

describe("BILL_ONLY_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「解説のない議案を公開するとき」と同じ項目", () => {
    expect(readDocumentBillOnlyNumbers()).toEqual([
      ...BILL_ONLY_CHECKLIST_NUMBERS,
    ]);
  });

  it("全体の一覧から、同じ文の項目を取り出す", () => {
    expect(BILL_ONLY_PUBLISH_CHECKLIST.map((item) => item.number)).toEqual([
      ...BILL_ONLY_CHECKLIST_NUMBERS,
    ]);
  });
});

describe("PETITION_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「請願・陳情を公開するとき」と同じ項目", () => {
    expect(readDocumentSectionNumbers("請願・陳情を公開するとき")).toEqual([
      ...PETITION_CHECKLIST_NUMBERS,
    ]);
  });

  it("全体の一覧から、同じ文の項目を取り出す", () => {
    expect(PETITION_PUBLISH_CHECKLIST.map((item) => item.number)).toEqual([
      ...PETITION_CHECKLIST_NUMBERS,
    ]);
  });
});

describe("QUESTION_NOTICE_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「発言通告を公開するとき」と同じ項目", () => {
    expect(readDocumentSectionNumbers("発言通告を公開するとき")).toEqual([
      ...QUESTION_NOTICE_CHECKLIST_NUMBERS,
    ]);
  });

  it("全体の一覧から、同じ文の項目を取り出す", () => {
    expect(
      QUESTION_NOTICE_PUBLISH_CHECKLIST.map((item) => item.number)
    ).toEqual([...QUESTION_NOTICE_CHECKLIST_NUMBERS]);
  });
});

describe("BUDGET_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「当初予算を公開するとき」と同じ項目", () => {
    expect(readDocumentSectionNumbers("当初予算を公開するとき")).toEqual([
      ...BUDGET_CHECKLIST_NUMBERS,
    ]);
  });

  it("数字を出典と照らし合わせる項目（2）が入っている", () => {
    expect(BUDGET_PUBLISH_CHECKLIST.map((item) => item.number)).toEqual([
      ...BUDGET_CHECKLIST_NUMBERS,
    ]);
    expect(BUDGET_PUBLISH_CHECKLIST.some((item) => item.number === 2)).toBe(
      true
    );
  });
});

describe("QUESTION_SUMMARY_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「質問の要約を公開するとき」と同じ項目", () => {
    expect(readDocumentSectionNumbers("質問の要約を公開するとき")).toEqual([
      ...QUESTION_SUMMARY_CHECKLIST_NUMBERS,
    ]);
  });

  it("全体の一覧から、同じ文の項目を取り出す", () => {
    expect(
      QUESTION_SUMMARY_PUBLISH_CHECKLIST.map((item) => item.number)
    ).toEqual([...QUESTION_SUMMARY_CHECKLIST_NUMBERS]);
  });
});

/** 文書の「レポートだけで見る項目」の表から、番号・分類・項目の文を読む。 */
function readDocumentInterviewReportOnlyItems(): {
  number: number;
  category: string;
  text: string;
}[] {
  const markdown = readFileSync(DOC_PATH, "utf8");
  const section =
    markdown.split("#### レポートだけで見る項目")[1]?.split(/\n##+ /)[0] ?? "";
  return section
    .split("\n")
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter((cells) => /^\d+$/.test(cells[1] ?? ""))
    .map((cells) => ({
      number: Number(cells[1]),
      category: cells[2],
      text: cells[3],
    }));
}

describe("INTERVIEW_REPORT_PUBLISH_CHECKLIST", () => {
  it("docs/shinshu/publish-checklist.md の「AI インタビューのレポートを公開するとき」と同じ項目", () => {
    expect(
      readDocumentSectionNumbers("AI インタビューのレポートを公開するとき")
    ).toEqual([...INTERVIEW_REPORT_CHECKLIST_NUMBERS]);
  });

  it("レポートだけで見る項目は、文書の表と同じ文", () => {
    expect(
      INTERVIEW_REPORT_ONLY_CHECKLIST.map(({ number, category, text }) => ({
        number,
        category,
        text,
      }))
    ).toEqual(readDocumentInterviewReportOnlyItems());
  });

  it("全体の一覧の項目のあとに、レポートだけの項目を続きの番号で並べる", () => {
    expect(
      INTERVIEW_REPORT_PUBLISH_CHECKLIST.map((item) => item.number)
    ).toEqual([6, 8, 10, 11, 12, 13, 14, 15]);
    expect(INTERVIEW_REPORT_ONLY_CHECKLIST[0].number).toBe(
      PUBLISH_CHECKLIST.length + 1
    );
  });

  it("レポートだけの項目は、全体の一覧（解説の公開に出すもの）に入っていない", () => {
    const numbers = PUBLISH_CHECKLIST.map((item) => item.number as number);
    for (const item of INTERVIEW_REPORT_ONLY_CHECKLIST) {
      expect(numbers).not.toContain(item.number);
    }
  });
});
