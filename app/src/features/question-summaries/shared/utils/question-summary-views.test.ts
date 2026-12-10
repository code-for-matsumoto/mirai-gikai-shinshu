import { describe, expect, it } from "vitest";
import type {
  MinutesSource,
  QuestionSummaryItem,
} from "../types/question-summary-values.ts";
import { formatQuestionSummaryAuditLabel } from "./question-summary-audit-entries.ts";
import {
  formatPdfPages,
  hasUnpublishedSummaryChanges,
  minutesPdfHref,
  questionSummaryKey,
  toPublicQuestionSummary,
} from "./question-summary-views.ts";

const SOURCE: MinutesSource = {
  title: "令和8年11月定例会 第4号 会議録",
  url: "https://example.com/minutes.pdf",
  pageUrl: "https://example.com/minutes.html",
  pdfPageFrom: 12,
  pdfPageTo: 25,
  checkedOn: "2026-12-11",
};

const ITEMS: QuestionSummaryItem[] = [
  {
    heading: "峠道の拡幅",
    noticeTopic: "道路の整備について",
    question: "広げる考えを尋ねた。",
    answers: [{ responder: "建設部長", answer: "測量を始めると答えた。" }],
  },
  {
    heading: "観光の案内",
    noticeTopic: "前の通告の項目",
    question: "案内板を増やすよう求めた。",
    answers: [],
  },
];

describe("会議録の PDF へのリンクとページ", () => {
  it("PDF のはじめのページを開くリンクにする", () => {
    expect(minutesPdfHref(SOURCE)).toBe(
      "https://example.com/minutes.pdf#page=12"
    );
  });

  it("ページの範囲を書く（1ページだけなら1つ）", () => {
    expect(formatPdfPages(SOURCE)).toBe("PDF の12〜25ページ");
    expect(formatPdfPages({ ...SOURCE, pdfPageTo: 12 })).toBe("PDF の12ページ");
  });
});

describe("toPublicQuestionSummary", () => {
  it("いまの通告にない項目への結びつけは出さず、公開した日を日本時間の日付にする", () => {
    const summary = toPublicQuestionSummary(
      {
        items: ITEMS,
        source: SOURCE,
        origin: "ai_draft",
        publishedAt: "2026-12-10T16:00:00Z",
      },
      ["道路の整備について", "観光について"]
    );
    expect(summary.items.map((item) => item.noticeTopic)).toEqual([
      "道路の整備について",
      null,
    ]);
    expect(summary.source.pdfHref).toBe(
      "https://example.com/minutes.pdf#page=12"
    );
    expect(summary.source.pagesLabel).toBe("PDF の12〜25ページ");
    expect(summary.originLabel).toContain("AI の下書き");
    expect(summary.publishedOn).toBe("2026-12-11");
  });
});

describe("hasUnpublishedSummaryChanges", () => {
  const published = {
    publishStatus: "published" as const,
    items: ITEMS,
    source: SOURCE,
    origin: "human" as const,
    publishedItems: ITEMS,
    publishedSource: SOURCE,
    publishedOrigin: "human" as const,
  };

  it("公開した版と同じなら false、違えば true", () => {
    expect(hasUnpublishedSummaryChanges(published)).toBe(false);
    expect(
      hasUnpublishedSummaryChanges({ ...published, items: ITEMS.slice(1) })
    ).toBe(true);
    expect(
      hasUnpublishedSummaryChanges({
        ...published,
        source: { ...SOURCE, pdfPageTo: 26 },
      })
    ).toBe(true);
  });

  it("下書きなら false", () => {
    expect(
      hasUnpublishedSummaryChanges({
        ...published,
        publishStatus: "draft",
        publishedItems: null,
      })
    ).toBe(false);
  });
});

describe("鍵と操作の記録の文", () => {
  it("種類と発言者の鍵をつなぐ", () => {
    expect(questionSummaryKey({ kind: "general", speakerKey: "abc" })).toBe(
      "general:abc"
    );
  });

  it("どの会期のだれの要約かを書く（本文は入れない）", () => {
    expect(
      formatQuestionSummaryAuditLabel({
        sessionName: "令和8年11月定例会",
        kind: "general",
        speakerName: "見本 太郎",
      })
    ).toBe("令和8年11月定例会の一般質問（見本 太郎）の要約");
  });
});
