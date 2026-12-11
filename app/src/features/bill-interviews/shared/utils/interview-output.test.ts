import { describe, expect, it } from "vitest";
import {
  checkQuestionOutput,
  checkSummaryOutput,
  toModerationFlags,
  toPillarSuggestions,
} from "./interview-output.ts";
import {
  MAX_INTERVIEW_QUESTION_LENGTH,
  MAX_INTERVIEW_SUMMARY_LENGTH,
} from "./interview-settings.ts";

describe("interview-output", () => {
  it("次の質問: 空白をそろえ、空と長すぎるものと形の違うものを断る", () => {
    expect(
      checkQuestionOutput({ done: false, question: " どう\n 思いますか？ " }, 0)
    ).toEqual({ ok: true, kind: "question", question: "どう 思いますか？" });
    expect(checkQuestionOutput({ done: false, question: " " }, 0)).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(
      checkQuestionOutput(
        {
          done: false,
          question: "あ".repeat(MAX_INTERVIEW_QUESTION_LENGTH + 1),
        },
        0
      )
    ).toEqual({ ok: false, reason: "too_long" });
    expect(checkQuestionOutput("文", 0)).toEqual({
      ok: false,
      reason: "invalid_shape",
    });
  });

  it("答えが5つそろう前は、終えさせない（質問があれば質問を使う）", () => {
    expect(checkQuestionOutput({ done: true, question: "" }, 4)).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(checkQuestionOutput({ done: true, question: "次は？" }, 4)).toEqual({
      ok: true,
      kind: "question",
      question: "次は？",
    });
    expect(checkQuestionOutput({ done: true, question: "" }, 5)).toEqual({
      ok: true,
      kind: "finished",
    });
  });

  it("要約: 段落の区切りを残し、3つ以上続く改行を2つにする", () => {
    expect(checkSummaryOutput({ summary: " 1行目 \r\n\n\n\n 2行目 " })).toEqual(
      { ok: true, summary: "1行目\n\n2行目" }
    );
    expect(checkSummaryOutput({ summary: "" })).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(
      checkSummaryOutput({
        summary: "あ".repeat(MAX_INTERVIEW_SUMMARY_LENGTH + 1),
      })
    ).toEqual({ ok: false, reason: "too_long" });
  });

  it("確認の印と柱の案を読む", () => {
    expect(
      toModerationFlags({ personalInfo: true, abuse: true, offTopic: false })
    ).toEqual(["personal_info", "abuse"]);
    expect(toModerationFlags({})).toBeNull();
    expect(
      toPillarSuggestions({ pillars: ["a", "a", " b ", "", "c"] })
    ).toEqual(["a", "b", "c"]);
    expect(toPillarSuggestions({ pillars: "a" })).toBeNull();
  });
});
