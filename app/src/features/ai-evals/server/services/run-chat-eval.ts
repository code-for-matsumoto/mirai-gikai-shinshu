import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { estimateChatCostMicroUsd } from "#src/features/bill-chat/shared/utils/estimate-chat-cost.ts";
import type { ChatAnswerer } from "#src/features/bill-chat/server/chat-answerer.ts";
import { CHAT_INSTRUCTIONS } from "#src/features/bill-chat/shared/data/chat-prompt.ts";
import {
  buildChatMaterial,
  buildChatPrompt,
  type ChatMaterial,
  type ChatPrompt,
} from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { buildChatMessages } from "#src/features/bill-chat/shared/utils/chat-input.ts";
import { CHAT_JUDGE_RUBRIC } from "../../shared/data/chat-judge-rubric.ts";
import type { ChatEvalCase } from "../../shared/types/chat-eval-case.ts";
import {
  EVAL_REPORT_FORMAT_VERSION,
  type EvalCaseReport,
  type EvalReport,
} from "../../shared/types/eval-report.ts";
import {
  buildChatJudgePrompt,
  chatJudgeChecks,
  checkChatJudgeOutput,
  toChatJudgeScores,
} from "../../shared/utils/chat-judge.ts";
import { fingerprint } from "../../shared/utils/fingerprint.ts";
import { scoreChatAnswer } from "../../shared/utils/score-chat-answer.ts";
import type { ChatAnswerJudge } from "../chat-answer-judge.ts";

/** 評価の種類の名前（結果の suite）。`pnpm ai:eval --suite chat-answer`。 */
export const CHAT_EVAL_SUITE = "chat-answer";

/** 1つの答えを待つ長さの上限（ミリ秒）。 */
const ANSWER_TIMEOUT_MS = 60_000;

export type ChatEvalOptions = {
  answerer: ChatAnswerer;
  /** null なら採点しない（機械で確かめる分だけ）。 */
  judge: ChatAnswerJudge | null;
  /** 費用の目安の上限（100万分の1ドル）。達したら残りのケースは呼ばない。null なら上限なし。 */
  maxCostMicroUsd: number | null;
  onCaseDone?: (report: EvalCaseReport, index: number, total: number) => void;
  clock?: () => number;
  now?: () => Date;
};

type CasePrompt = { material: ChatMaterial; prompt: ChatPrompt };

/** ケースの材料と、LLM に渡すもの。サイトの AI チャットと同じ関数で組み立てる。 */
function buildCasePrompt(evalCase: ChatEvalCase): CasePrompt {
  const material = buildChatMaterial(evalCase.material);
  return {
    material,
    prompt: buildChatPrompt(
      material,
      buildChatMessages(evalCase.history, evalCase.question)
    ),
  };
}

function costOf(modelId: AiModelId, usage: AiUsage | null): number | null {
  return usage ? estimateAiCostMicroUsd(modelId, usage) : null;
}

/** ケースの目印。ケースの中身と、組み立てた材料と会話から作る（指示は prompt の目印に入る）。 */
function caseFingerprint(evalCase: ChatEvalCase): Promise<string> {
  const { material, prompt } = buildCasePrompt(evalCase);
  return fingerprint(
    JSON.stringify([evalCase, material.text, prompt.messages])
  );
}

async function emptyReport(
  evalCase: ChatEvalCase,
  status: EvalCaseReport["status"],
  failure: string | null
): Promise<EvalCaseReport> {
  return {
    caseId: evalCase.id,
    label: evalCase.label,
    fingerprint: await caseFingerprint(evalCase),
    status,
    failure,
    checks: [],
    judge: null,
    judgeFailure: null,
    usage: { generation: null, judge: null },
    costMicroUsd: { generation: null, judge: null },
    durationMs: 0,
  };
}

type CollectedAnswer =
  | {
      ok: true;
      text: string;
      truncated: boolean;
      usage: AiUsage | null;
      webSearches: number;
    }
  | { ok: false; reason: string };

/** 答えの流れを最後まで読み、本文と使った量にまとめる。 */
async function collectAnswer(
  answerer: ChatAnswerer,
  prompt: ChatPrompt
): Promise<CollectedAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_TIMEOUT_MS);
  let text = "";
  try {
    for await (const event of answerer.answer(prompt, controller.signal)) {
      switch (event.type) {
        case "text":
          text += event.text;
          break;
        case "finish":
          return {
            ok: true,
            text,
            truncated: event.truncated,
            usage: event.usage,
            webSearches: event.webSearches,
          };
        case "error":
          return {
            ok: false,
            reason: `答えの生成に失敗した（${event.kind}）`,
          };
        case "aborted":
          return { ok: false, reason: "答えが時間内に終わらなかった" };
      }
    }
    return { ok: false, reason: "答えの流れが終わりの知らせなしに切れた" };
  } finally {
    clearTimeout(timer);
  }
}

async function evaluateCase(
  evalCase: ChatEvalCase,
  options: ChatEvalOptions,
  clock: () => number
): Promise<EvalCaseReport> {
  const { answerer, judge } = options;
  const startedAt = clock();
  const elapsed = () => Math.max(0, Math.round(clock() - startedAt));
  const { material, prompt } = buildCasePrompt(evalCase);

  const collected = await collectAnswer(answerer, prompt);
  const report = await emptyReport(evalCase, "scored", null);
  if (!collected.ok) {
    return {
      ...report,
      status: "generation_failed",
      failure: collected.reason,
      durationMs: elapsed(),
    };
  }
  report.usage.generation = collected.usage;
  // ウェブ検索の料金も足す（サイトの1日の上限と同じ数え方）。
  report.costMicroUsd.generation = collected.usage
    ? estimateChatCostMicroUsd(
        answerer.modelId,
        collected.usage,
        collected.webSearches
      )
    : null;
  if (collected.text.trim() === "") {
    return {
      ...report,
      status: "output_invalid",
      failure: "答えが空だった",
      durationMs: elapsed(),
    };
  }
  report.checks = scoreChatAnswer(evalCase, material, collected.text);
  report.checks.push({
    id: "format:not-truncated",
    aspect: "format",
    scope: null,
    passed: !collected.truncated,
    description: "出力の上限で切れていない",
  });

  if (judge) {
    const judged = await judge.judge(
      buildChatJudgePrompt(evalCase, material, collected.text)
    );
    report.usage.judge = judged.usage;
    report.costMicroUsd.judge = costOf(judge.modelId, judged.usage);
    if (!judged.ok) {
      report.judgeFailure = judged.reason;
    } else {
      const checked = checkChatJudgeOutput(judged.output);
      if (checked.ok) {
        report.judge = toChatJudgeScores(checked.output);
        report.checks.push(...chatJudgeChecks(checked.output));
      } else {
        report.judgeFailure = checked.reason;
      }
    }
  }
  report.durationMs = elapsed();
  return report;
}

function caseCost(report: EvalCaseReport): number {
  return (
    (report.costMicroUsd.generation ?? 0) + (report.costMicroUsd.judge ?? 0)
  );
}

/**
 * AI チャットの答えの評価を、ケースを1つずつ順に流す。
 * 答えは、サイトの AI チャットと同じ指示・同じ材料の組み立て・同じ答える関数で作る。
 * 結果には、プロンプトとモデルが返した本文を入れない。
 */
export async function runChatEval(
  cases: readonly ChatEvalCase[],
  options: ChatEvalOptions
): Promise<EvalReport> {
  const clock = options.clock ?? Date.now;
  const now = options.now ?? (() => new Date());
  const createdAt = now().toISOString();
  const reports: EvalCaseReport[] = [];
  let spent = 0;
  for (const [index, evalCase] of cases.entries()) {
    const report =
      options.maxCostMicroUsd !== null && spent >= options.maxCostMicroUsd
        ? await emptyReport(
            evalCase,
            "skipped",
            "費用の上限に達したので呼ばなかった"
          )
        : await evaluateCase(evalCase, options, clock);
    spent += caseCost(report);
    reports.push(report);
    options.onCaseDone?.(report, index, cases.length);
  }
  return {
    formatVersion: EVAL_REPORT_FORMAT_VERSION,
    suite: CHAT_EVAL_SUITE,
    createdAt,
    models: {
      generator: options.answerer.modelId,
      judge: options.judge?.modelId ?? null,
    },
    fingerprints: {
      prompt: await fingerprint(CHAT_INSTRUCTIONS),
      rubric: options.judge ? await fingerprint(CHAT_JUDGE_RUBRIC) : null,
      cases: await fingerprint(
        JSON.stringify(reports.map((report) => report.fingerprint))
      ),
    },
    cases: reports,
  };
}
