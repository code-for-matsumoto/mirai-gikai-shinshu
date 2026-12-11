import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import type { ChatMaterialInput } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { findPublishedExplanations } from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import { EXPLANATION_LEVELS } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { findBillDetailForAdmin } from "#src/features/bills/server/repositories/bill-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type { InterviewAiFlag } from "../../shared/types/interview-values.ts";
import {
  buildInterviewModerationPrompt,
  buildInterviewPillarPrompt,
} from "../../shared/utils/build-interview-prompt.ts";
import {
  toModerationFlags,
  toPillarSuggestions,
} from "../../shared/utils/interview-output.ts";
import type { InterviewAi, InterviewAiResult } from "../interview-ai.ts";
import {
  finishInterviewRequest,
  insertInterviewRequest,
} from "../repositories/interview-request-repository.ts";
import {
  findInterviewResponseForAdmin,
  updateInterviewResponseAiCheck,
} from "../repositories/interview-response-repository.ts";

/*
 * 回答を受け付けたあとの AI の確認と、管理画面の「AI に柱の案を作らせる」。
 * どちらも、使った量を interview_requests に残す（本文・プロンプト・モデルが返した文は残さない）。
 */

export type InterviewAiCallDeps = {
  now: () => Date;
  clock?: () => number;
};

/**
 * 管理画面から呼ぶときの材料。議案（下書きに戻っていてもよい）と、公開している解説。
 * 議案がなければ null。
 */
export async function loadInterviewMaterialForAdmin(
  db: Database,
  billId: number
): Promise<ChatMaterialInput | null> {
  const detail = await findBillDetailForAdmin(db, billId);
  if (!detail) {
    return null;
  }
  const explanations = await findPublishedExplanations(db, billId);
  const ordered = EXPLANATION_LEVELS.flatMap((level) =>
    explanations.filter((explanation) => explanation.level === level)
  );
  return {
    bill: { bill: detail.bill, session: detail.session, steps: detail.steps },
    explanations: ordered.map((explanation) => ({
      level: explanation.level,
      headline: explanation.headline,
      summary: explanation.summary,
      body: explanation.body,
      sources: explanation.sources,
    })),
  };
}

/** 1回の呼び出しを記録しながら行う。 */
async function recordedCall(
  db: Database,
  input: {
    interviewId: number;
    kind: "moderation" | "pillar_suggestion";
    modelId: Parameters<typeof estimateAiCostMicroUsd>[0];
  },
  deps: InterviewAiCallDeps,
  call: () => Promise<InterviewAiResult>,
  readOutput: (output: unknown) => boolean
): Promise<InterviewAiResult & { recognized: boolean }> {
  const clock = deps.clock ?? Date.now;
  const requestId = await insertInterviewRequest(db, {
    interviewId: input.interviewId,
    kind: input.kind,
    sessionHash: null,
    modelId: input.modelId,
    now: deps.now(),
  });
  const startedAt = clock();
  const result = await call();
  const recognized = result.ok && readOutput(result.output);
  const usage: AiUsage | null = result.usage;
  await finishInterviewRequest(db, requestId, {
    outcome: recognized ? "succeeded" : "failed",
    errorKind: result.ok ? (recognized ? null : "出力の形が違う") : result.kind,
    usage,
    estimatedCostMicroUsd: usage
      ? estimateAiCostMicroUsd(input.modelId, usage)
      : null,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
    finishedAt: deps.now(),
  });
  return { ...result, recognized };
}

export type ModerationTarget = {
  responseId: number;
  interviewId: number;
  material: ChatMaterialInput;
  transcript: Parameters<
    typeof buildInterviewModerationPrompt
  >[1]["transcript"];
  summary: string;
};

/**
 * 回答を AI に確かめさせ、印（個人の情報・乱暴な言葉・議案と関係のない話）を回答に書く。
 * 失敗したら「失敗」とし、回答は残す（管理者が画面からやり直せる）。
 * ai が null（キーがない）なら、呼ばずに「失敗」にする。
 */
export async function runInterviewModeration(
  db: Database,
  ai: InterviewAi | null,
  target: ModerationTarget,
  deps: InterviewAiCallDeps
): Promise<{ ok: boolean }> {
  if (ai === null) {
    await updateInterviewResponseAiCheck(db, target.responseId, {
      status: "failed",
      flags: [],
      errorKind: "LLM のキーがない",
      checkedAt: deps.now(),
    });
    return { ok: false };
  }
  let flags: InterviewAiFlag[] | null = null;
  const result = await recordedCall(
    db,
    {
      interviewId: target.interviewId,
      kind: "moderation",
      modelId: ai.modelId,
    },
    deps,
    () =>
      ai.moderate(
        buildInterviewModerationPrompt(target.material, {
          transcript: target.transcript,
          summary: target.summary,
        })
      ),
    (output) => {
      flags = toModerationFlags(output);
      return flags !== null;
    }
  );
  await updateInterviewResponseAiCheck(db, target.responseId, {
    status: result.recognized ? "done" : "failed",
    flags: flags ?? [],
    errorKind: result.recognized
      ? null
      : result.ok
        ? "出力の形が違う"
        : result.kind,
    checkedAt: deps.now(),
  });
  return { ok: result.recognized };
}

/**
 * 管理画面の「AI の確認をやり直す」。回答と議案を読み直して確かめる。
 * 回答・インタビューの議案がなければ not_found。
 */
export async function retryInterviewModeration(
  db: Database,
  ai: InterviewAi | null,
  input: { responseId: number; billId: number },
  deps: InterviewAiCallDeps
): Promise<{ ok: boolean } | { notFound: true }> {
  const response = await findInterviewResponseForAdmin(db, input.responseId);
  const material = response
    ? await loadInterviewMaterialForAdmin(db, input.billId)
    : null;
  if (!response || !material) {
    return { notFound: true };
  }
  return runInterviewModeration(
    db,
    ai,
    {
      responseId: response.id,
      interviewId: response.interviewId,
      material,
      transcript: response.transcript,
      summary: response.summary,
    },
    deps
  );
}

export type PillarSuggestionResult =
  | { ok: true; pillars: string[] }
  | { ok: false; reason: "not_found" | "ai_failed" };

/**
 * 「AI に柱の案を作らせる」。案を返すだけで、保存しない（管理者がフォームで直して保存する）。
 * goal は、フォームにいま書いてある「聞きたいこと」（保存する前のものでもよい）。
 */
export async function suggestInterviewPillars(
  db: Database,
  ai: InterviewAi,
  input: { interviewId: number; billId: number; goal: string },
  deps: InterviewAiCallDeps
): Promise<PillarSuggestionResult> {
  const material = await loadInterviewMaterialForAdmin(db, input.billId);
  if (!material) {
    return { ok: false, reason: "not_found" };
  }
  let pillars: string[] | null = null;
  const result = await recordedCall(
    db,
    {
      interviewId: input.interviewId,
      kind: "pillar_suggestion",
      modelId: ai.pillarModelId,
    },
    deps,
    () =>
      ai.suggestPillars(
        buildInterviewPillarPrompt({ ...material, goal: input.goal })
      ),
    (output) => {
      pillars = toPillarSuggestions(output);
      return pillars !== null && pillars.length > 0;
    }
  );
  return result.recognized && pillars !== null
    ? { ok: true, pillars }
    : { ok: false, reason: "ai_failed" };
}
