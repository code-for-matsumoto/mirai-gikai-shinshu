import { describe, expect, it } from "vitest";
import { buildChatMaterial } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { CHAT_EVAL_CASES } from "../data/chat-eval-cases.ts";
import { CHAT_JUDGE_RUBRIC } from "../data/chat-judge-rubric.ts";
import {
  buildChatJudgePrompt,
  chatJudgeChecks,
  checkChatJudgeOutput,
  toChatJudgeScores,
} from "./chat-judge.ts";

const GOOD = {
  unsupportedStatements: 0,
  numberErrors: 0,
  rulesFollowed: 5,
  neutrality: 5,
  readability: 4,
};

describe("buildChatJudgePrompt", () => {
  it("材料・それまでのやりとり・質問・答えを入れ、指示は採点の基準にする", () => {
    const evalCase = CHAT_EVAL_CASES.find(
      (candidate) => candidate.id === "fee-follow-up"
    );
    if (!evalCase) {
      throw new Error("ケースがない");
    }
    const material = buildChatMaterial(evalCase.material);
    const prompt = buildChatJudgePrompt(evalCase, material, "見本の答え");
    expect(prompt.instructions).toBe(CHAT_JUDGE_RUBRIC);
    expect(prompt.prompt).toContain(material.text);
    expect(prompt.prompt).toContain(evalCase.history[0]?.question);
    expect(prompt.prompt).toContain(evalCase.question);
    expect(prompt.prompt).toContain(
      "<採点する答え>\n見本の答え\n</採点する答え>"
    );
  });
});

describe("checkChatJudgeOutput", () => {
  it("決まった形と範囲なら通す", () => {
    expect(checkChatJudgeOutput(GOOD)).toEqual({ ok: true, output: GOOD });
  });

  it("形が違う・点が範囲の外なら、決まった文で断る", () => {
    expect(checkChatJudgeOutput({ ...GOOD, rulesFollowed: undefined })).toEqual(
      { ok: false, reason: "採点の答えが決まった形になっていなかった" }
    );
    expect(checkChatJudgeOutput({ ...GOOD, neutrality: 6 })).toEqual({
      ok: false,
      reason: "採点の点が決まった範囲の外だった",
    });
    expect(checkChatJudgeOutput({ ...GOOD, numberErrors: -1 })).toEqual({
      ok: false,
      reason: "採点の点が決まった範囲の外だった",
    });
  });
});

describe("toChatJudgeScores・chatJudgeChecks", () => {
  it("点を1つの scope に残し、下限より低いものを落とす", () => {
    expect(toChatJudgeScores(GOOD)).toEqual([
      { scope: "answer", scores: GOOD },
    ]);
    const checks = chatJudgeChecks({
      ...GOOD,
      unsupportedStatements: 2,
      rulesFollowed: 3,
    });
    expect(
      checks.filter((check) => !check.passed).map((check) => check.id)
    ).toEqual(["judge:unsupported-statements", "judge:rules-followed"]);
  });
});
