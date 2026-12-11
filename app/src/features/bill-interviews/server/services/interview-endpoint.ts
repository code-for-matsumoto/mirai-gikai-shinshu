import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { japanDayWindow } from "#src/features/bill-chat/shared/utils/decide-chat-intake.ts";
import { checkReportRequest } from "#src/features/error-reports/shared/utils/error-report-request.ts";
import type { Database } from "#src/lib/database.ts";
import { INTERVIEW_CONSENT_VERSION } from "../../shared/data/interview-consent.ts";
import {
  buildInterviewerPrompt,
  buildInterviewSummaryPrompt,
} from "../../shared/utils/build-interview-prompt.ts";
import {
  decideInterviewAiIntake,
  decideInterviewSubmitIntake,
  type InterviewIntakeDecision,
  type InterviewUsageCounts,
} from "../../shared/utils/decide-interview-intake.ts";
import type {
  InterviewErrorResponse,
  InterviewFailureReason,
  InterviewNextResponse,
  InterviewSubmitResponse,
  InterviewSummaryResponse,
} from "../../shared/utils/interview-api.ts";
import {
  countAnswers,
  type InterviewNextInput,
  type InterviewSubmitInput,
  type ReadInterviewInputResult,
  readInterviewNextInput,
  readInterviewSubmitInput,
  readInterviewSummaryInput,
} from "../../shared/utils/interview-input.ts";
import {
  checkQuestionOutput,
  checkSummaryOutput,
} from "../../shared/utils/interview-output.ts";
import {
  MAX_INTERVIEW_QUESTIONS,
  MAX_INTERVIEW_REQUEST_BYTES,
} from "../../shared/utils/interview-settings.ts";
import type { InterviewAi, InterviewAiResult } from "../interview-ai.ts";
import {
  buildInterviewSessionCookie,
  createInterviewSessionToken,
  hashInterviewSessionToken,
  readInterviewSessionToken,
} from "../interview-session.ts";
import {
  countInterviewUsage,
  finishInterviewRequest,
  insertInterviewRequest,
  recordInterviewSubmit,
} from "../repositories/interview-request-repository.ts";
import { insertInterviewResponse } from "../repositories/interview-response-repository.ts";
import { runInterviewModeration } from "./interview-ai-calls.ts";
import {
  type InterviewTarget,
  loadInterviewTarget,
} from "./interview-target.ts";

/*
 * AI インタビューの API（POST /api/interview/next・summary・submit）の中身。
 * routes/api/interview/*.ts から呼ぶ。確かめ方は AI チャット（chat-endpoint.ts）に合わせる。
 *
 * 確かめる順: Origin と Content-Type と大きさ → キーがあるか（next・summary）→ 本文の形と
 * 同意した文面の版 → 公開している議案で、インタビューを開いていて、サイト全体で受け付けて
 * いるか → 回数と費用の上限 → AI を呼ぶ／回答を保存する。
 *
 * - 「送る」（submit）の前は、対話の本文を保存しない。使った量（interview_requests）だけを残す
 * - 対話・要約の本文は、ログにもエラーの応答にも出さない。DB のエラーの文言には、ドライバが
 *   SQL のパラメータ（本文）を入れることがあるので、記録するのはエラーの種類（name）だけにする
 * - 匿名のセッションの Cookie は、Cookie がないか形が違うときに、ここで発行する
 */

export type InterviewRequest = {
  url: string;
  origin: string | undefined;
  contentType: string | undefined;
  contentLength: string | undefined;
  cookie: string | undefined;
  /** 本文を読む。確かめが済んでから呼ぶ。 */
  readText: () => Promise<string>;
  /** 読む人がリクエストをやめたら中止される（あれば）。 */
  signal?: AbortSignal;
};

/** エラーの記録に出すもの。種類だけで、文言（本文やパラメータが入りうる）は渡さない。 */
export type InterviewErrorLogger = (message: string, errorName: string) => void;

export type InterviewEndpointDeps = {
  /** LLM の呼び出し。キーがなければ null。 */
  ai: InterviewAi | null;
  now: () => Date;
  /** かかった時間を測る時計（ミリ秒）。 */
  clock?: () => number;
  /** 応答を返したあとも続ける処理（「送る」のあとの AI の確認）を、Worker に知らせる。 */
  waitUntil: (promise: Promise<unknown>) => void;
  logError?: InterviewErrorLogger;
  createToken?: () => string;
};

const defaultLogger: InterviewErrorLogger = (message, errorName) => {
  console.error(message, errorName);
};

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Type": "application/json; charset=utf-8",
};

function json(
  status: number,
  body:
    | InterviewErrorResponse
    | InterviewNextResponse
    | InterviewSummaryResponse
    | InterviewSubmitResponse,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...headers },
  });
}

function failure(
  status: number,
  reason: InterviewFailureReason,
  headers: Record<string, string> = {}
): Response {
  return json(status, { ok: false, reason }, headers);
}

type Accepted<T> = {
  input: T;
  target: Extract<InterviewTarget, { kind: "open" }>;
  sessionHash: string;
  counts: InterviewUsageCounts;
  secondsUntilNextDay: number;
  /** 新しく発行したときだけ。応答に Set-Cookie で付ける。 */
  cookieHeaders: Record<string, string>;
};

/** 3つの API で同じ確かめ。通らなければ、返す応答。 */
async function accept<T extends InterviewNextInput>(
  db: Database,
  request: InterviewRequest,
  deps: InterviewEndpointDeps,
  options: {
    needsAi: boolean;
    read: (json: unknown) => ReadInterviewInputResult<T>;
    logMessage: string;
  }
): Promise<Accepted<T> | Response> {
  const logError = deps.logError ?? defaultLogger;
  const check = checkReportRequest(request, MAX_INTERVIEW_REQUEST_BYTES);
  if (!check.ok) {
    return failure(check.status, check.reason);
  }
  if (options.needsAi && deps.ai === null) {
    return failure(503, "unavailable");
  }
  let body: unknown;
  try {
    const text = await request.readText();
    if (new TextEncoder().encode(text).length > MAX_INTERVIEW_REQUEST_BYTES) {
      return failure(413, "unsupported");
    }
    body = JSON.parse(text);
  } catch {
    // 読めない JSON。文言は出さない（本文の一部が入るため）。
    return failure(400, "invalid");
  }
  const input = options.read(body);
  if (!input.ok) {
    switch (input.reason) {
      case "consent_outdated":
        return failure(409, "consent_outdated");
      case "page_not_found":
        return failure(404, "page_not_found");
      default:
        return failure(400, "invalid");
    }
  }
  try {
    const target = await loadInterviewTarget(db, input.value);
    if (target.kind === "not_found") {
      return failure(404, "page_not_found");
    }
    if (target.kind === "not_accepting") {
      return failure(409, "not_accepting");
    }
    let token = readInterviewSessionToken(request.cookie);
    const cookieHeaders: Record<string, string> = {};
    if (token === null) {
      token = (deps.createToken ?? createInterviewSessionToken)();
      cookieHeaders["Set-Cookie"] = buildInterviewSessionCookie(token);
    }
    const sessionHash = await hashInterviewSessionToken(token);
    const now = deps.now();
    const day = japanDayWindow(now);
    const counts = await countInterviewUsage(db, {
      sessionHash,
      now,
      todayStartedFrom: day.startedFrom,
    });
    return {
      input: input.value,
      target,
      sessionHash,
      counts,
      secondsUntilNextDay: day.secondsUntilNextDay,
      cookieHeaders,
    };
  } catch (error) {
    logError(options.logMessage, errorName(error));
    return failure(500, "error");
  }
}

function refuse(
  decision: Extract<InterviewIntakeDecision, { ok: false }>,
  cookieHeaders: Record<string, string>
): Response {
  return failure(429, decision.reason, {
    "Retry-After": String(decision.retryAfterSeconds),
    ...cookieHeaders,
  });
}

/** AI を1回呼び、使った量を残す。DB に書けなかったら例外を投げる。 */
async function recordedAiCall(
  db: Database,
  ai: InterviewAi,
  accepted: Accepted<InterviewNextInput>,
  kind: "question" | "summary",
  deps: InterviewEndpointDeps,
  call: () => Promise<InterviewAiResult>,
  isUsable: (result: InterviewAiResult) => boolean
): Promise<InterviewAiResult & { usable: boolean }> {
  const clock = deps.clock ?? Date.now;
  const requestId = await insertInterviewRequest(db, {
    interviewId: accepted.target.interviewId,
    kind,
    sessionHash: accepted.sessionHash,
    modelId: ai.modelId,
    now: deps.now(),
  });
  const startedAt = clock();
  const result = await call();
  const usable = isUsable(result);
  await finishInterviewRequest(db, requestId, {
    outcome: usable ? "succeeded" : "failed",
    errorKind: usable ? null : result.ok ? "出力が使えない" : result.kind,
    usage: result.usage,
    estimatedCostMicroUsd: result.usage
      ? estimateAiCostMicroUsd(ai.modelId, result.usage)
      : null,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
    finishedAt: deps.now(),
  });
  return { ...result, usable };
}

/** 次の質問（POST /api/interview/next）。 */
export async function handleInterviewNext(
  db: Database,
  request: InterviewRequest,
  deps: InterviewEndpointDeps
): Promise<Response> {
  const accepted = await accept(db, request, deps, {
    needsAi: true,
    read: readInterviewNextInput,
    logMessage: "AI インタビューの質問を受け付けられなかった",
  });
  if (accepted instanceof Response) {
    return accepted;
  }
  const ai = deps.ai as InterviewAi;
  const answers = countAnswers(accepted.input.transcript);
  if (answers >= MAX_INTERVIEW_QUESTIONS) {
    // 質問の数の上限。AI を呼ばずに、要約に進ませる。
    return json(200, { ok: true, kind: "finished" }, accepted.cookieHeaders);
  }
  const decision = decideInterviewAiIntake(
    accepted.counts,
    accepted.secondsUntilNextDay
  );
  if (!decision.ok) {
    return refuse(decision, accepted.cookieHeaders);
  }
  try {
    let checked: ReturnType<typeof checkQuestionOutput> | null = null;
    const result = await recordedAiCall(
      db,
      ai,
      accepted,
      "question",
      deps,
      () =>
        ai.nextQuestion(
          buildInterviewerPrompt(
            accepted.target.material,
            accepted.input.transcript
          ),
          request.signal
        ),
      (result) => {
        checked = result.ok
          ? checkQuestionOutput(result.output, answers)
          : null;
        return checked?.ok === true;
      }
    );
    const question = checked as ReturnType<typeof checkQuestionOutput> | null;
    if (!result.usable || question === null || !question.ok) {
      return failure(502, "ai_failed", accepted.cookieHeaders);
    }
    return json(
      200,
      question.kind === "finished"
        ? { ok: true, kind: "finished" }
        : { ok: true, kind: "question", question: question.question },
      accepted.cookieHeaders
    );
  } catch (error) {
    (deps.logError ?? defaultLogger)(
      "AI インタビューの質問を作れなかった",
      errorName(error)
    );
    return failure(500, "error", accepted.cookieHeaders);
  }
}

/** 要約（POST /api/interview/summary）。 */
export async function handleInterviewSummary(
  db: Database,
  request: InterviewRequest,
  deps: InterviewEndpointDeps
): Promise<Response> {
  const accepted = await accept(db, request, deps, {
    needsAi: true,
    read: readInterviewSummaryInput,
    logMessage: "AI インタビューの要約を受け付けられなかった",
  });
  if (accepted instanceof Response) {
    return accepted;
  }
  const ai = deps.ai as InterviewAi;
  const decision = decideInterviewAiIntake(
    accepted.counts,
    accepted.secondsUntilNextDay
  );
  if (!decision.ok) {
    return refuse(decision, accepted.cookieHeaders);
  }
  try {
    let checked: ReturnType<typeof checkSummaryOutput> | null = null;
    const result = await recordedAiCall(
      db,
      ai,
      accepted,
      "summary",
      deps,
      () =>
        ai.summarize(
          buildInterviewSummaryPrompt(
            accepted.target.material,
            accepted.input.transcript
          ),
          request.signal
        ),
      (result) => {
        checked = result.ok ? checkSummaryOutput(result.output) : null;
        return checked?.ok === true;
      }
    );
    const summary = checked as ReturnType<typeof checkSummaryOutput> | null;
    if (!result.usable || summary === null || !summary.ok) {
      return failure(502, "ai_failed", accepted.cookieHeaders);
    }
    return json(
      200,
      { ok: true, summary: summary.summary },
      accepted.cookieHeaders
    );
  } catch (error) {
    (deps.logError ?? defaultLogger)(
      "AI インタビューの要約を作れなかった",
      errorName(error)
    );
    return failure(500, "error", accepted.cookieHeaders);
  }
}

/**
 * 「送る」（POST /api/interview/submit）。ここで初めて、対話と要約を保存する。
 * キーがなくても受け付ける（答え終えた人の回答を失わないため）。AI の確認は応答を返した
 * あとに行い、失敗しても回答は残す（管理者が画面からやり直せる）。
 */
export async function handleInterviewSubmit(
  db: Database,
  request: InterviewRequest,
  deps: InterviewEndpointDeps
): Promise<Response> {
  const logError = deps.logError ?? defaultLogger;
  const accepted = await accept<InterviewSubmitInput>(db, request, deps, {
    needsAi: false,
    read: readInterviewSubmitInput,
    logMessage: "AI インタビューの回答を受け付けられなかった",
  });
  if (accepted instanceof Response) {
    return accepted;
  }
  const decision = decideInterviewSubmitIntake(
    accepted.counts,
    accepted.secondsUntilNextDay
  );
  if (!decision.ok) {
    return refuse(decision, accepted.cookieHeaders);
  }
  let responseId: number;
  try {
    const now = deps.now();
    responseId = await insertInterviewResponse(db, {
      interviewId: accepted.target.interviewId,
      transcript: accepted.input.transcript,
      summary: accepted.input.summary,
      stance: accepted.input.stance,
      consentVersion: INTERVIEW_CONSENT_VERSION,
      now,
    });
    await recordInterviewSubmit(db, {
      interviewId: accepted.target.interviewId,
      sessionHash: accepted.sessionHash,
      now,
    });
  } catch (error) {
    logError("AI インタビューの回答を保存できなかった", errorName(error));
    return failure(500, "error", accepted.cookieHeaders);
  }
  const moderation = runInterviewModeration(
    db,
    deps.ai,
    {
      responseId,
      interviewId: accepted.target.interviewId,
      material: accepted.target.material,
      transcript: accepted.input.transcript,
      summary: accepted.input.summary,
    },
    { now: deps.now, clock: deps.clock }
  ).catch((error) => {
    logError("AI インタビューの回答を確かめられなかった", errorName(error));
  });
  deps.waitUntil(moderation);
  return json(200, { ok: true }, accepted.cookieHeaders);
}
