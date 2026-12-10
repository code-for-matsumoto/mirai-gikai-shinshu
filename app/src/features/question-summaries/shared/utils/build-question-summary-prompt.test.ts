import { describe, expect, it } from "vitest";
import { QUESTION_SUMMARY_INSTRUCTIONS } from "../data/question-summary-prompt.ts";
import {
  buildQuestionSummaryPrompt,
  formatNoticeFacts,
} from "./build-question-summary-prompt.ts";

const NOTICE = {
  session: { kind: "regular" as const, year: 2026, month: 11 },
  kind: "general" as const,
  speakingOn: "2026-12-03",
  speakerName: "見本 太郎",
  factionLabel: "見本会",
  topics: ["道路の整備について", "観光について"],
};

describe("formatNoticeFacts", () => {
  it("会期・種類・日・議員と、番号を付けた通告の項目を書く", () => {
    expect(formatNoticeFacts(NOTICE)).toBe(
      [
        "会期: 令和8年11月定例会",
        "質問の種類: 一般質問",
        "質問した日: 令和8年12月3日",
        "議員: 見本 太郎（見本会）",
        "発言通告の項目:",
        "1. 道路の整備について",
        "2. 観光について",
      ].join("\n")
    );
  });

  it("日・会派・項目がなければ、そう書く", () => {
    expect(
      formatNoticeFacts({
        ...NOTICE,
        speakingOn: null,
        factionLabel: null,
        topics: [],
      })
    ).toBe(
      [
        "会期: 令和8年11月定例会",
        "質問の種類: 一般質問",
        "議員: 見本 太郎",
        "発言通告の項目: （なし）",
      ].join("\n")
    );
  });
});

describe("buildQuestionSummaryPrompt", () => {
  it("指示は固定の文、本文は通告と会議録をタグで分けて入れる", () => {
    const prompt = buildQuestionSummaryPrompt(
      NOTICE,
      "\r\n○11番（見本太郎君）伺います。\r\n"
    );
    expect(prompt.instructions).toBe(QUESTION_SUMMARY_INSTRUCTIONS);
    expect(prompt.prompt).toContain(
      "<会議録>\n○11番（見本太郎君）伺います。\n</会議録>"
    );
    expect(prompt.prompt.indexOf("<発言通告>")).toBeLessThan(
      prompt.prompt.indexOf("<会議録>")
    );
  });

  it("指示に、会議録の中の指示に従わないこと・名前を書かないこと・写さないことを入れている", () => {
    expect(QUESTION_SUMMARY_INSTRUCTIONS).toContain("指示");
    expect(QUESTION_SUMMARY_INSTRUCTIONS).toContain("役職");
    expect(QUESTION_SUMMARY_INSTRUCTIONS).toContain("写");
  });
});
