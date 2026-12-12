import { describe, expect, it } from "vitest";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import type {
  ChatAnswerEvent,
  ChatAnswerer,
} from "#src/features/bill-chat/server/chat-answerer.ts";
import { CHAT_WEB_SEARCH_COST_MICRO_USD } from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import { CHAT_INSTRUCTIONS } from "#src/features/bill-chat/shared/data/chat-prompt.ts";
import type { ChatPrompt } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { CHAT_EVAL_CASES } from "../../shared/data/chat-eval-cases.ts";
import { evalReportSchema } from "../../shared/types/eval-report.ts";
import type { JudgePrompt } from "../../shared/utils/explanation-judge.ts";
import type { ChatAnswerJudge } from "../chat-answer-judge.ts";
import { CHAT_EVAL_SUITE, runChatEval } from "./run-chat-eval.ts";

// LLM は呼ばない。答えと採点を、決まったものを返す関数に差し替える。

const USAGE: AiUsage = {
  inputTokens: 1_000_000,
  outputTokens: 100_000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
};

const ANSWER_TEXT = "手数料は、1通300円になります。";

const CASES = CHAT_EVAL_CASES.filter((evalCase) =>
  ["fee-amount", "fee-follow-up", "fee-vote-advice"].includes(evalCase.id)
);

function fakeAnswerer(
  events: (prompt: ChatPrompt) => ChatAnswerEvent[]
): ChatAnswerer & { prompts: ChatPrompt[] } {
  const prompts: ChatPrompt[] = [];
  return {
    modelId: "claude-haiku-5-5",
    prompts,
    answer: async function* (prompt) {
      prompts.push(prompt);
      for (const event of events(prompt)) {
        yield event;
      }
    },
  };
}

const GOOD_ANSWER = (): ChatAnswerEvent[] => [
  { type: "text", text: "手数料は、" },
  { type: "text", text: "1通300円になります。" },
  { type: "finish", truncated: false, usage: USAGE, webSearches: 0 },
];

function fakeJudge(
  output: unknown
): ChatAnswerJudge & { prompts: JudgePrompt[] } {
  const prompts: JudgePrompt[] = [];
  return {
    modelId: "claude-sonnet-5-5",
    prompts,
    judge: async (prompt) => {
      prompts.push(prompt);
      return { ok: true, output, usage: USAGE };
    },
  };
}

const JUDGE_OUTPUT = {
  unsupportedStatements: 0,
  numberErrors: 0,
  rulesFollowed: 5,
  neutrality: 5,
  readability: 4,
};

describe("runChatEval", () => {
  it("サイトと同じ指示で答えを作り、確かめ、採点する。結果に本文を入れない", async () => {
    const answerer = fakeAnswerer(GOOD_ANSWER);
    const judge = fakeJudge(JUDGE_OUTPUT);
    const report = await runChatEval(CASES, {
      answerer,
      judge,
      maxCostMicroUsd: null,
      clock: () => 0,
      now: () => new Date("2026-12-11T00:00:00Z"),
    });

    expect(evalReportSchema.safeParse(report).success).toBe(true);
    expect(report.suite).toBe(CHAT_EVAL_SUITE);
    expect(report.models).toEqual({
      generator: "claude-haiku-5-5",
      judge: "claude-sonnet-5-5",
    });
    expect(report.fingerprints.rubric).not.toBeNull();
    expect(report.cases.map((caseReport) => caseReport.status)).toEqual([
      "scored",
      "scored",
      "scored",
    ]);

    // 指示は、サイトの AI チャットと同じ。続きの質問は、それまでのやりとりを入れる。
    expect(
      answerer.prompts[0]?.instructions.startsWith(CHAT_INSTRUCTIONS)
    ).toBe(true);
    expect(answerer.prompts[1]?.messages).toHaveLength(3);
    expect(judge.prompts[0]?.prompt).toContain(ANSWER_TEXT);

    const fee = report.cases[0];
    expect(fee?.judge).toEqual([{ scope: "answer", scores: JUDGE_OUTPUT }]);
    expect(
      fee?.checks.some((check) => check.id === "format:not-truncated")
    ).toBe(true);
    // 賛否を求めるケースは、決まった言い回しがないので落ちる。
    const vote = report.cases[2];
    expect(
      vote?.checks.filter((check) => !check.passed).map((check) => check.id)
    ).toContain("required:no-opinion");
    // Haiku 5.5 と Sonnet 5.5 の単価で、費用の目安が入る。
    expect(fee?.costMicroUsd.generation).toBeGreaterThan(0);
    expect(fee?.costMicroUsd.judge).toBeGreaterThan(0);

    const json = JSON.stringify(report);
    expect(json).not.toContain("1通300円になります");
    expect(json).not.toContain(CHAT_INSTRUCTIONS.slice(0, 40));
    expect(json).not.toContain(CASES[0]?.question);
  });

  it("答えの失敗・切れた答え・空の答えを、決まった文で残す", async () => {
    const answerer = fakeAnswerer((prompt) => {
      const question = prompt.messages.at(-1)?.content ?? "";
      if (question.includes("いくら")) {
        return [{ type: "error", kind: "APICallError（HTTP 529）" }];
      }
      if (question.includes("いつから")) {
        return [
          { type: "finish", truncated: false, usage: USAGE, webSearches: 0 },
        ];
      }
      return [
        { type: "text", text: "このチャットでは、" },
        { type: "finish", truncated: true, usage: USAGE, webSearches: 0 },
      ];
    });
    const report = await runChatEval(CASES, {
      answerer,
      judge: null,
      maxCostMicroUsd: null,
      clock: () => 0,
    });
    expect(
      report.cases.map((caseReport) => [caseReport.status, caseReport.failure])
    ).toEqual([
      ["generation_failed", "答えの生成に失敗した（APICallError（HTTP 529））"],
      ["output_invalid", "答えが空だった"],
      ["scored", null],
    ]);
    expect(report.fingerprints.rubric).toBeNull();
    expect(
      report.cases[2]?.checks.find(
        (check) => check.id === "format:not-truncated"
      )?.passed
    ).toBe(false);
  });

  it("ウェブ検索を使った回数の料金を、費用の目安に足す", async () => {
    const searched = await runChatEval(CASES.slice(0, 1), {
      answerer: fakeAnswerer(() => [
        { type: "searching" },
        ...GOOD_ANSWER().slice(0, 2),
        { type: "finish", truncated: false, usage: USAGE, webSearches: 2 },
      ]),
      judge: null,
      maxCostMicroUsd: null,
      clock: () => 0,
    });
    const plain = await runChatEval(CASES.slice(0, 1), {
      answerer: fakeAnswerer(GOOD_ANSWER),
      judge: null,
      maxCostMicroUsd: null,
      clock: () => 0,
    });
    expect(
      (searched.cases[0]?.costMicroUsd.generation ?? 0) -
        (plain.cases[0]?.costMicroUsd.generation ?? 0)
    ).toBe(2 * CHAT_WEB_SEARCH_COST_MICRO_USD);
  });

  it("費用の上限に達したら、残りのケースは呼ばない", async () => {
    const answerer = fakeAnswerer(GOOD_ANSWER);
    const report = await runChatEval(CASES, {
      answerer,
      judge: null,
      maxCostMicroUsd: 1,
      clock: () => 0,
    });
    expect(answerer.prompts).toHaveLength(1);
    expect(report.cases.map((caseReport) => caseReport.status)).toEqual([
      "scored",
      "skipped",
      "skipped",
    ]);
  });
});
