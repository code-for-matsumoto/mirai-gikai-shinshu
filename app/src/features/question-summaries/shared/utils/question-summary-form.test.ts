import { describe, expect, it } from "vitest";
import { QUESTION_SUMMARY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { MAX_MINUTES_TEXT_LENGTH } from "../types/question-summary-values.ts";
import {
  questionSummaryAiImportFormSchema,
  questionSummaryAiStartFormSchema,
  questionSummaryEditFormSchema,
  questionSummaryPublishFormSchema,
} from "./question-summary-form.ts";

const SOURCE = {
  title: "令和8年11月定例会 第4号 会議録",
  url: "https://example.com/minutes.pdf",
  pageUrl: "https://example.com/minutes.html",
  pdfPageFrom: "12",
  pdfPageTo: "25",
  checkedOn: "2026-12-11",
};

const BLANK_SOURCE = {
  title: "",
  url: "",
  pageUrl: "",
  pdfPageFrom: "",
  pdfPageTo: "",
  checkedOn: "",
};

function issuePaths(result: { error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.error?.issues.map((issue) => issue.path.join(".")) ?? [];
}

describe("questionSummaryEditFormSchema", () => {
  it("空の項目と答えを無視し、出典の数字を数にする", () => {
    const result = questionSummaryEditFormSchema.safeParse({
      origin: "ai_draft",
      source: SOURCE,
      items: [
        {
          heading: " 峠道の拡幅 ",
          noticeTopic: "道路の整備について",
          question: "広げる考えを尋ねた。\r\n冬の通行止めを挙げた。",
          answers: [
            { responder: "建設部長", answer: "測量を始めると答えた。" },
            { responder: "", answer: "" },
          ],
        },
        { heading: "", noticeTopic: "", question: "", answers: [] },
      ],
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      origin: "ai_draft",
      source: { ...SOURCE, pdfPageFrom: 12, pdfPageTo: 25 },
      items: [
        {
          heading: "峠道の拡幅",
          noticeTopic: "道路の整備について",
          question: "広げる考えを尋ねた。\n冬の通行止めを挙げた。",
          answers: [
            { responder: "建設部長", answer: "測量を始めると答えた。" },
          ],
        },
      ],
    });
  });

  it("出典がすべて空なら null、項目がなくても保存できる", () => {
    const result = questionSummaryEditFormSchema.safeParse({
      origin: "human",
      source: BLANK_SOURCE,
    });
    expect(result.data).toEqual({ origin: "human", source: null, items: [] });
  });

  it("出典の欠け・ページの逆転・項目の欠け・答えの片方だけを、欄ごとの誤りにする", () => {
    const result = questionSummaryEditFormSchema.safeParse({
      origin: "human",
      source: { ...SOURCE, url: "", pdfPageFrom: "30" },
      items: [
        {
          heading: "",
          noticeTopic: "",
          question: "尋ねた。",
          answers: [{ responder: "知事", answer: "" }],
        },
      ],
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([
      "source.url",
      "source.pdfPageTo",
      "items.0.heading",
      "items.0.answers.0.answer",
    ]);
  });

  it("http の URL は受け付けない", () => {
    const result = questionSummaryEditFormSchema.safeParse({
      origin: "human",
      source: { ...SOURCE, url: "http://example.com/minutes.pdf" },
    });
    expect(issuePaths(result)).toEqual(["source.url"]);
  });
});

describe("questionSummaryPublishFormSchema", () => {
  const schema = questionSummaryPublishFormSchema(
    QUESTION_SUMMARY_PUBLISH_CHECKLIST
  );
  const all = QUESTION_SUMMARY_PUBLISH_CHECKLIST.map((item) =>
    String(item.number)
  );

  it("すべての項目の印と版数がそろえば通す", () => {
    expect(
      schema.safeParse({ checkedRevision: "3", checklist: all }).success
    ).toBe(true);
  });

  it("印が1つでも欠けていれば通さない", () => {
    expect(
      schema.safeParse({ checkedRevision: "3", checklist: all.slice(1) })
        .success
    ).toBe(false);
  });
});

describe("questionSummaryAiStartFormSchema", () => {
  it("出典のすべての欄と本文を求める", () => {
    const result = questionSummaryAiStartFormSchema.safeParse({
      source: BLANK_SOURCE,
      text: " ",
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toContain("source.title");
    expect(issuePaths(result)).toContain("text");
  });

  it("本文の長さの上限を超えたら通さない", () => {
    const result = questionSummaryAiStartFormSchema.safeParse({
      source: SOURCE,
      text: "あ".repeat(MAX_MINUTES_TEXT_LENGTH + 1),
    });
    expect(issuePaths(result)).toEqual(["text"]);
  });

  it("改行をそろえて返す", () => {
    const result = questionSummaryAiStartFormSchema.safeParse({
      source: SOURCE,
      text: "○11番（見本太郎君）\r\n伺います。",
    });
    expect(result.data?.text).toBe("○11番（見本太郎君）\n伺います。");
    expect(result.data?.source.pdfPageTo).toBe(25);
  });
});

describe("questionSummaryAiImportFormSchema", () => {
  it("下書きと版数を数にする", () => {
    expect(
      questionSummaryAiImportFormSchema.parse({
        draftId: "4",
        checkedRevision: "2",
      })
    ).toEqual({ draftId: 4, checkedRevision: 2 });
  });
});
