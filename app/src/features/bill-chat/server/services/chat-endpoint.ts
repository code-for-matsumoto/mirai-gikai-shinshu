import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { checkReportRequest } from "#src/features/error-reports/shared/utils/error-report-request.ts";
import type { Database } from "#src/lib/database.ts";
import {
  buildChatMaterial,
  buildChatPrompt,
  buildSiteChatMaterial,
  type ChatMaterial,
} from "../../shared/utils/build-chat-prompt.ts";
import { citedSourceNumbers } from "../../shared/utils/chat-citations.ts";
import {
  type ChatInput,
  readChatInput,
} from "../../shared/utils/chat-input.ts";
import {
  CHAT_REFUSED_RECORD_DAILY_LIMIT,
  MAX_CHAT_REQUEST_BYTES,
  MAX_CHAT_STORED_ANSWER_LENGTH,
} from "../../shared/utils/chat-settings.ts";
import {
  CHAT_STREAM_CONTENT_TYPE,
  type ChatErrorResponse,
  type ChatFailureReason,
  type ChatStreamEvent,
  encodeChatStreamEvent,
} from "../../shared/utils/chat-stream.ts";
import {
  decideChatIntake,
  japanDayWindow,
} from "../../shared/utils/decide-chat-intake.ts";
import { estimateChatCostMicroUsd } from "../../shared/utils/estimate-chat-cost.ts";
import type { ChatAnswerer } from "../chat-answerer.ts";
import {
  buildChatSessionCookie,
  createChatSessionToken,
  hashChatSessionToken,
  readChatSessionToken,
} from "../chat-session.ts";
import {
  type ChatRequestFinish,
  countChatUsage,
  finishChatRequest,
  insertChatRequest,
  insertRefusedChatRequest,
} from "../repositories/chat-request-repository.ts";
import { loadChatTarget, loadSiteChatMaterial } from "./chat-material.ts";

export type ChatRequest = {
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
export type ChatErrorLogger = (message: string, errorName: string) => void;

export type ChatEndpointDeps = {
  /** 答えを作る関数。LLM のキーがなければ null（チャットを出していない）。 */
  answerer: ChatAnswerer | null;
  now: () => Date;
  /** かかった時間を測る時計（ミリ秒）。 */
  clock?: () => number;
  /**
   * 応答を返したあとも続ける処理を、Worker に知らせる（終わりの記録）。
   * 読む人がページを離れても、記録を書き終えるため。
   */
  waitUntil: (promise: Promise<unknown>) => void;
  logError?: ChatErrorLogger;
  createToken?: () => string;
};

const defaultLogger: ChatErrorLogger = (message, errorName) => {
  console.error(message, errorName);
};

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** いまの質問（会話の最後の発言）。 */
function lastQuestion(messages: readonly { content: string }[]): string {
  return messages.at(-1)?.content ?? "";
}

type ChatTargetMaterial = { billId: number | null; material: ChatMaterial };

/**
 * 質問したページの材料を読む。議案のページは、解説のない議案でも答える（公開して
 * いない議案は null）。そのほかのページは、このサイトの説明と注目の議案を材料にする。
 * 用語の解説は、利用者がこの会話で書いた文に出てくる語も足す。
 */
async function loadChatTargetMaterial(
  db: Database,
  input: ChatInput,
  now: Date
): Promise<ChatTargetMaterial | null> {
  const options = {
    questionText: input.messages
      .filter((message) => message.role === "user")
      .map((message) => message.content)
      .join("\n"),
  };
  if (input.page.kind === "bill") {
    const target = await loadChatTarget(db, input.page, {
      requireExplanation: false,
    });
    return target
      ? {
          billId: target.billId,
          material: buildChatMaterial(target.material, options),
        }
      : null;
  }
  const site = await loadSiteChatMaterial(db, toJapanDate(now));
  return { billId: null, material: buildSiteChatMaterial(site, options) };
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function failure(
  status: number,
  reason: ChatFailureReason,
  headers: Record<string, string> = {}
): Response {
  const body: ChatErrorResponse = { ok: false, reason };
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

/**
 * AI チャットの API（POST /api/chat）の中身。routes/api/chat.ts から呼ぶ。
 *
 * 質問と答えの本文は、DB（chat_requests）にだけ残し、ログ・エラーの応答には出さない。
 * DB のエラーの文言には、ドライバが SQL のパラメータ（本文）を入れることがあるので、
 * 記録するのはエラーの種類（name）だけにする。
 * 質問は受け付けたとき（上限で断ったときも、1日の件数の上限まで）に、答えは流し終えた
 * ところ（止めた・失敗したときは届いたところまで）で残す。
 *
 * 確かめる順: Origin と Content-Type と大きさ → キーがあるか → 本文の形 → 公開している
 * 議案で、公開している解説があるか → 回数と費用の上限 → 答えを流す。
 * 匿名のセッションの Cookie は、Cookie がないか形が違うときに、ここで発行する。
 */
export async function handleChatRequest(
  db: Database,
  request: ChatRequest,
  deps: ChatEndpointDeps
): Promise<Response> {
  const logError = deps.logError ?? defaultLogger;
  const check = checkReportRequest(request, MAX_CHAT_REQUEST_BYTES);
  if (!check.ok) {
    return failure(check.status, check.reason);
  }
  if (deps.answerer === null) {
    return failure(503, "unavailable");
  }
  const answerer = deps.answerer;

  let json: unknown;
  try {
    const text = await request.readText();
    if (new TextEncoder().encode(text).length > MAX_CHAT_REQUEST_BYTES) {
      return failure(413, "unsupported");
    }
    json = JSON.parse(text);
  } catch {
    // 読めない JSON。文言は出さない（本文の一部が入るため）。
    return failure(400, "invalid");
  }
  const input = readChatInput(json);
  if (!input.ok) {
    return input.reason === "invalid"
      ? failure(400, "invalid")
      : failure(404, "page_not_found");
  }

  const now = deps.now();
  let target: ChatTargetMaterial | null;
  let sessionHash: string;
  let issuedToken: string | null = null;
  let requestId: number;
  try {
    target = await loadChatTargetMaterial(db, input.value, now);
    if (target === null) {
      return failure(404, "page_not_found");
    }
    let token = readChatSessionToken(request.cookie);
    if (token === null) {
      token = (deps.createToken ?? createChatSessionToken)();
      issuedToken = token;
    }
    sessionHash = await hashChatSessionToken(token);
    const day = japanDayWindow(now);
    const counts = await countChatUsage(db, {
      sessionHash,
      now,
      todayStartedFrom: day.startedFrom,
    });
    const decision = decideChatIntake(counts, day.secondsUntilNextDay);
    if (!decision.ok) {
      // 断った質問も残す（悪用に気づくため）。1日の件数の上限を超えたら残さない。
      if (counts.siteTodayRefused < CHAT_REFUSED_RECORD_DAILY_LIMIT) {
        try {
          await insertRefusedChatRequest(db, {
            billId: target.billId,
            conversationId: input.value.conversationId,
            sessionHash,
            question: lastQuestion(input.value.messages),
            modelId: answerer.modelId,
            reason: decision.reason,
            now,
          });
        } catch (error) {
          logError(
            "AI チャットの断った質問を記録できなかった",
            errorName(error)
          );
        }
      }
      return failure(429, decision.reason, {
        "Retry-After": String(decision.retryAfterSeconds),
        ...(issuedToken
          ? { "Set-Cookie": buildChatSessionCookie(issuedToken) }
          : {}),
      });
    }
    requestId = await insertChatRequest(db, {
      billId: target.billId,
      conversationId: input.value.conversationId,
      sessionHash,
      question: lastQuestion(input.value.messages),
      modelId: answerer.modelId,
      now,
    });
  } catch (error) {
    logError("AI チャットの質問を受け付けられなかった", errorName(error));
    return failure(500, "error");
  }

  const { material } = target;
  const prompt = buildChatPrompt(material, input.value.messages);
  const clock = deps.clock ?? Date.now;
  const abort = new AbortController();
  request.signal?.addEventListener("abort", () => abort.abort(), {
    once: true,
  });

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event: ChatStreamEvent) =>
    writer.write(encoder.encode(encodeChatStreamEvent(event)));

  const task = (async () => {
    const startedAt = clock();
    let outcome: ChatRequestFinish["outcome"] = "failed";
    let errorKind: string | null = null;
    let usage: AiUsage | null = null;
    let webSearches = 0;
    // 残す答え。届いたものをつなぐだけにする（Workers の CPU の時間を短くするため）。
    let answer = "";
    try {
      await send({ type: "sources", sources: material.sources });
      for await (const event of answerer.answer(prompt, abort.signal)) {
        if (event.type === "text") {
          if (answer.length < MAX_CHAT_STORED_ANSWER_LENGTH) {
            answer = `${answer}${event.text}`.slice(
              0,
              MAX_CHAT_STORED_ANSWER_LENGTH
            );
          }
          await send({ type: "text", text: event.text });
        } else if (event.type === "searching") {
          await send({ type: "searching" });
        } else if (event.type === "links") {
          await send({ type: "links", urls: event.urls });
        } else if (event.type === "finish") {
          usage = event.usage;
          webSearches = event.webSearches;
          outcome = event.truncated ? "truncated" : "answered";
          await send({ type: "done", truncated: event.truncated });
          break;
        } else if (event.type === "error") {
          errorKind = event.kind;
          outcome = "failed";
          await send({ type: "error" });
          break;
        } else {
          outcome = "aborted";
          break;
        }
      }
      await writer.close();
    } catch {
      // 応答を書けなかった（読む人がやめた・ページを離れた）。LLM の呼び出しも止める。
      if (outcome !== "answered" && outcome !== "truncated") {
        outcome = "aborted";
      }
      abort.abort();
      await writer.abort().catch(() => {});
    }
    try {
      await finishChatRequest(db, requestId, {
        outcome,
        errorKind,
        answer: answer === "" ? null : answer,
        citedSources: answer === "" ? [] : citedSourceNumbers(answer),
        usage,
        estimatedCostMicroUsd: usage
          ? estimateChatCostMicroUsd(answerer.modelId, usage, webSearches)
          : null,
        durationMs: Math.max(0, Math.round(clock() - startedAt)),
        finishedAt: deps.now(),
      });
    } catch (error) {
      logError("AI チャットの答えを記録できなかった", errorName(error));
    }
  })();
  deps.waitUntil(task);

  return new Response(readable, {
    status: 200,
    headers: {
      ...BASE_HEADERS,
      "Content-Type": CHAT_STREAM_CONTENT_TYPE,
      ...(issuedToken
        ? { "Set-Cookie": buildChatSessionCookie(issuedToken) }
        : {}),
    },
  });
}
