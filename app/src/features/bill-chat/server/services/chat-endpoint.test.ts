import { chatRequests } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { ChatPrompt } from "../../shared/utils/build-chat-prompt.ts";
import {
  CHAT_SESSION_COOKIE_NAME,
  CHAT_SESSION_HOURLY_LIMIT,
  CHAT_WEB_SEARCH_COST_MICRO_USD,
} from "../../shared/utils/chat-settings.ts";
import {
  type ChatStreamEvent,
  splitChatStreamChunk,
} from "../../shared/utils/chat-stream.ts";
import type { ChatAnswerEvent, ChatAnswerer } from "../chat-answerer.ts";
import { hashChatSessionToken } from "../chat-session.ts";
import { insertChatRequest } from "../repositories/chat-request-repository.ts";
import {
  type ChatEndpointDeps,
  type ChatRequest,
  handleChatRequest,
} from "./chat-endpoint.ts";
import {
  CHAT_TEST_PAGES,
  DRAFT_MARKER,
  PUBLISHED_MARKER,
  seedChatBills,
} from "./fixtures/seed-chat-bills.ts";

const SITE = "https://example.org";
/** 質問と答えの目印。ログ・DB・エラーに出ないことを確かめる。 */
const QUESTION = "質問の目印：見本の手数料はいくらになりますか？";
const ANSWER_PARTS = ["答えの目印：", "300円になります", "[出典2]。"];
const TOKEN = "a".repeat(43);
const CONVERSATION = "0f8e2b9c-3d4a-4b5c-8d6e-7f8091a2b3c4";

function request(
  payload: unknown,
  overrides: Partial<ChatRequest> = {}
): ChatRequest {
  return {
    url: `${SITE}/api/chat`,
    origin: SITE,
    contentType: "application/json",
    contentLength: undefined,
    cookie: undefined,
    readText: async () =>
      typeof payload === "string" ? payload : JSON.stringify(payload),
    ...overrides,
  };
}

function question(pagePath: string = CHAT_TEST_PAGES.withExplanation) {
  return {
    pagePath,
    conversationId: CONVERSATION,
    messages: [{ role: "user", content: QUESTION }],
  };
}

/** 決まった出来事を返す、LLM を呼ばない答え手。受け取ったプロンプトを残す。 */
function fakeAnswerer(
  events: ChatAnswerEvent[] = [
    ...ANSWER_PARTS.map((text) => ({ type: "text" as const, text })),
    {
      type: "finish",
      truncated: false,
      usage: {
        inputTokens: 3000,
        outputTokens: 200,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        reasoningTokens: null,
      },
      webSearches: 0,
    },
  ]
): ChatAnswerer & { prompts: ChatPrompt[]; signals: AbortSignal[] } {
  const prompts: ChatPrompt[] = [];
  const signals: AbortSignal[] = [];
  return {
    modelId: "claude-haiku-5-5",
    prompts,
    signals,
    answer: async function* (prompt, signal) {
      prompts.push(prompt);
      signals.push(signal);
      for (const event of events) {
        yield event;
      }
    },
  };
}

type Harness = {
  deps: ChatEndpointDeps;
  logs: string[];
  tasks: Promise<unknown>[];
};

function harness(answerer: ChatAnswerer | null): Harness {
  const logs: string[] = [];
  const tasks: Promise<unknown>[] = [];
  return {
    logs,
    tasks,
    deps: {
      answerer,
      now: () => new Date(),
      waitUntil: (promise) => {
        tasks.push(promise);
      },
      logError: (message, name) => {
        logs.push(`${message} ${name}`);
      },
      createToken: () => TOKEN,
    },
  };
}

async function readEvents(response: Response): Promise<ChatStreamEvent[]> {
  const text = await response.text();
  return splitChatStreamChunk("", `${text}\n`).events;
}

describe("handleChatRequest", () => {
  let testDb: TestDb;
  let billId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ withExplanationId: billId } = await seedChatBills(testDb.db));
  });

  beforeEach(async () => {
    await testDb.db.delete(chatRequests);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開している議案への質問に、出典の一覧と答えを流し、質問と答えを記録する", async () => {
    const answerer = fakeAnswerer();
    const { deps, logs, tasks } = harness(answerer);
    const response = await handleChatRequest(
      testDb.db,
      request(question()),
      deps
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(
      "application/x-ndjson"
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    // Cookie がなかったので、匿名のセッションの Cookie を発行する。
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${CHAT_SESSION_COOKIE_NAME}=${TOKEN}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/api/chat");

    const events = await readEvents(response);
    await Promise.all(tasks);
    expect(events[0]?.type).toBe("sources");
    const sources = events[0]?.type === "sources" ? events[0].sources : [];
    expect(sources[0]).toMatchObject({ number: 1 });
    expect(sources[1]).toMatchObject({
      number: 2,
      href: "https://example.com/chat-test/summary.pdf",
    });
    expect(
      events
        .flatMap((event) => (event.type === "text" ? [event.text] : []))
        .join("")
    ).toBe(ANSWER_PARTS.join(""));
    expect(events.at(-1)).toEqual({ type: "done", truncated: false });

    // 材料は公開した版だけ。質問は会話の最後に入る。
    const prompt = answerer.prompts[0];
    expect(prompt?.instructions).toContain(PUBLISHED_MARKER);
    expect(prompt?.instructions).not.toContain(DRAFT_MARKER);
    expect(prompt?.messages).toEqual([{ role: "user", content: QUESTION }]);

    // 質問と答えの本文・示した出典の番号・使った量を残す。Cookie の値そのものは残さない。
    const rows = await testDb.db.select().from(chatRequests);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      billId,
      conversationId: CONVERSATION,
      question: QUESTION,
      answer: ANSWER_PARTS.join(""),
      citedSources: "[2]",
      outcome: "answered",
      modelId: "claude-haiku-5-5",
      inputTokens: 3000,
      outputTokens: 200,
      sessionHash: await hashChatSessionToken(TOKEN),
    });
    expect(rows[0]?.estimatedCostMicroUsd).toBe(400);
    expect(JSON.stringify(rows)).not.toContain(TOKEN);
    expect(logs).toEqual([]);
  });

  it("Cookie があれば、発行し直さず、同じセッションとして数える", async () => {
    const { deps, tasks } = harness(fakeAnswerer());
    const response = await handleChatRequest(
      testDb.db,
      request(question(), {
        cookie: `other=1; ${CHAT_SESSION_COOKIE_NAME}=${"b".repeat(43)}`,
      }),
      deps
    );
    await response.text();
    await Promise.all(tasks);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row?.sessionHash).toBe(await hashChatSessionToken("b".repeat(43)));
  });

  it("Origin がこのサイトでなければ 403。キーがなければ 503。どちらも Cookie を発行しない", async () => {
    const forbidden = await handleChatRequest(
      testDb.db,
      request(question(), { origin: "https://evil.example" }),
      harness(fakeAnswerer()).deps
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.headers.get("set-cookie")).toBeNull();

    const noContentType = await handleChatRequest(
      testDb.db,
      request(question(), { contentType: "text/plain" }),
      harness(fakeAnswerer()).deps
    );
    expect(noContentType.status).toBe(415);

    const unavailable = await handleChatRequest(
      testDb.db,
      request(question()),
      harness(null).deps
    );
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(unavailable.headers.get("set-cookie")).toBeNull();
  });

  it("解説のない議案には、議案の情報だけを材料に答える（書きかけの解説は入れない）", async () => {
    for (const path of [
      CHAT_TEST_PAGES.noExplanation,
      CHAT_TEST_PAGES.draftExplanation,
    ]) {
      const answerer = fakeAnswerer();
      const { deps, tasks } = harness(answerer);
      const response = await handleChatRequest(
        testDb.db,
        request(question(path)),
        deps
      );
      expect(response.status).toBe(200);
      await readEvents(response);
      await Promise.all(tasks);
      const instructions = answerer.prompts[0]?.instructions ?? "";
      expect(instructions).toContain("まだこのサイトの解説がありません");
      expect(instructions).not.toContain(DRAFT_MARKER);
      expect(instructions).not.toContain(PUBLISHED_MARKER);
    }
  });

  it("議案のページでない公開ページには、サイト全体の材料で答え、議案を記録しない", async () => {
    const answerer = fakeAnswerer();
    const { deps, tasks } = harness(answerer);
    const response = await handleChatRequest(
      testDb.db,
      request({
        ...question("/"),
        messages: [{ role: "user", content: "専決処分って何？" }],
      }),
      deps
    );
    expect(response.status).toBe(200);
    const events = await readEvents(response);
    await Promise.all(tasks);
    const sources = events[0]?.type === "sources" ? events[0].sources : [];
    expect(sources[0]).toMatchObject({ number: 1, href: "/about" });
    const instructions = answerer.prompts[0]?.instructions ?? "";
    expect(instructions).toContain("## このサイトについて");
    // 質問に出てくる語の用語の解説を、材料に足す。
    expect(instructions).toContain('語="専決処分"');
    expect(instructions).not.toContain(DRAFT_MARKER);
    const rows = await testDb.db.select().from(chatRequests);
    expect(rows.at(-1)?.billId).toBeNull();
  });

  it("公開していない議案・チャットを出さないページは 404。形の違う本文は 400", async () => {
    for (const path of [
      CHAT_TEST_PAGES.draftBill,
      "/admin/bills",
      "/sessions/2026-11-regular/bills/governor-1/interview",
    ]) {
      const answerer = fakeAnswerer();
      const response = await handleChatRequest(
        testDb.db,
        request(question(path)),
        harness(answerer).deps
      );
      expect(response.status).toBe(404);
      expect(answerer.prompts).toHaveLength(0);
    }
    const invalid = await handleChatRequest(
      testDb.db,
      request("{質問の目印"),
      harness(fakeAnswerer()).deps
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.text()).not.toContain("質問の目印");

    const tooLong = await handleChatRequest(
      testDb.db,
      request({
        pagePath: CHAT_TEST_PAGES.withExplanation,
        conversationId: CONVERSATION,
        messages: [{ role: "user", content: "あ".repeat(501) }],
      }),
      harness(fakeAnswerer()).deps
    );
    expect(tooLong.status).toBe(400);
    expect(await testDb.db.select().from(chatRequests)).toHaveLength(0);
  });

  it("セッションの回数の上限に達したら、LLM を呼ばずに 429 と Retry-After を返し、断った質問を残す", async () => {
    const hash = await hashChatSessionToken(TOKEN);
    for (let index = 0; index < CHAT_SESSION_HOURLY_LIMIT; index++) {
      await insertChatRequest(testDb.db, {
        billId,
        conversationId: CONVERSATION,
        sessionHash: hash,
        question: "前の質問",
        modelId: "claude-haiku-5-5",
        now: new Date(),
      });
    }
    const answerer = fakeAnswerer();
    const response = await handleChatRequest(
      testDb.db,
      request(question(), {
        cookie: `${CHAT_SESSION_COOKIE_NAME}=${TOKEN}`,
      }),
      harness(answerer).deps
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("3600");
    expect(await response.json()).toEqual({
      ok: false,
      reason: "session_hourly",
    });
    expect(answerer.prompts).toHaveLength(0);
    const rows = await testDb.db
      .select()
      .from(chatRequests)
      .orderBy(chatRequests.id);
    expect(rows).toHaveLength(CHAT_SESSION_HOURLY_LIMIT + 1);
    expect(rows.at(-1)).toMatchObject({
      outcome: "refused",
      errorKind: "session_hourly",
      question: QUESTION,
      answer: null,
      inputTokens: null,
    });

    // 断った質問は、次の判断の数に入れない（断られ続けないように）。
    const again = await handleChatRequest(
      testDb.db,
      request(question(), {
        cookie: `${CHAT_SESSION_COOKIE_NAME}=${TOKEN}`,
      }),
      harness(fakeAnswerer()).deps
    );
    expect(again.status).toBe(429);

    // ほかのセッションは、まだ送れる。
    const other = await handleChatRequest(
      testDb.db,
      request(question(), {
        cookie: `${CHAT_SESSION_COOKIE_NAME}=${"c".repeat(43)}`,
      }),
      harness(fakeAnswerer()).deps
    );
    expect(other.status).toBe(200);
    await other.text();
  });

  it("LLM が失敗したら、流れに error を送り、エラーの種類だけを記録する", async () => {
    const { deps, tasks, logs } = harness(
      fakeAnswerer([
        { type: "text", text: "答えの目印" },
        { type: "error", kind: "APICallError（HTTP 529）" },
      ])
    );
    const response = await handleChatRequest(
      testDb.db,
      request(question()),
      deps
    );
    const events = await readEvents(response);
    await Promise.all(tasks);
    expect(events.at(-1)).toEqual({ type: "error" });
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row).toMatchObject({
      outcome: "failed",
      errorKind: "APICallError（HTTP 529）",
      // 答えは届いたところまで残す。
      answer: "答えの目印",
      estimatedCostMicroUsd: null,
    });
    expect(logs).toEqual([]);
  });

  it("ウェブ検索を使ったら searching を流し、検索の料金を費用の目安に足す", async () => {
    const { deps, tasks } = harness(
      fakeAnswerer([
        { type: "searching" },
        { type: "text", text: "調べた答え" },
        {
          type: "finish",
          truncated: false,
          usage: {
            inputTokens: 3000,
            outputTokens: 200,
            cacheReadTokens: null,
            cacheWriteTokens: null,
            reasoningTokens: null,
          },
          webSearches: 2,
        },
      ])
    );
    const response = await handleChatRequest(
      testDb.db,
      request(question()),
      deps
    );
    const events = await readEvents(response);
    await Promise.all(tasks);
    expect(events.map((event) => event.type)).toEqual([
      "sources",
      "searching",
      "text",
      "done",
    ]);
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row?.estimatedCostMicroUsd).toBe(
      400 + 2 * CHAT_WEB_SEARCH_COST_MICRO_USD
    );
  });

  it("答えが長さの上限で切れたら truncated を送り、そう記録する", async () => {
    const { deps, tasks } = harness(
      fakeAnswerer([
        { type: "text", text: "途中まで" },
        { type: "finish", truncated: true, usage: null, webSearches: 0 },
      ])
    );
    const response = await handleChatRequest(
      testDb.db,
      request(question()),
      deps
    );
    const events = await readEvents(response);
    await Promise.all(tasks);
    expect(events.at(-1)).toEqual({ type: "done", truncated: true });
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row?.outcome).toBe("truncated");
  });

  it("読む人が途中でやめたら、LLM の呼び出しを止め、aborted と記録する", async () => {
    let release: () => void = () => {};
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    const answerer: ChatAnswerer & { signal?: AbortSignal } = {
      modelId: "claude-haiku-5-5",
      answer: async function* (_prompt, signal) {
        answerer.signal = signal;
        yield { type: "text", text: "答えの目印" };
        await waiting;
        yield { type: "text", text: "続き" };
        yield { type: "finish", truncated: false, usage: null, webSearches: 0 };
      },
    };
    const { deps, tasks } = harness(answerer);
    const response = await handleChatRequest(
      testDb.db,
      request(question()),
      deps
    );
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.cancel();
    release();
    await Promise.all(tasks);
    expect(answerer.signal?.aborted).toBe(true);
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row).toMatchObject({ outcome: "aborted", answer: "答えの目印" });
  });

  it("DB に書けなかったら 500。記録に出すのはエラーの種類だけ", async () => {
    const { deps, logs } = harness(fakeAnswerer());
    // 記録の行を足すところで、文言に本文の入ったエラーを投げる DB。
    const broken = new Proxy(testDb.db, {
      get(target, property) {
        if (property === "insert") {
          return () => {
            throw new TypeError(`SQL のパラメータ: ${QUESTION}`);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const response = await handleChatRequest(broken, request(question()), deps);
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("質問の目印");
    expect(logs).toEqual(["AI チャットの質問を受け付けられなかった TypeError"]);
  });

  it("答えを記録できなかったら、記録に出すのはエラーの種類だけ", async () => {
    const { deps, logs, tasks } = harness(fakeAnswerer());
    const broken = new Proxy(testDb.db, {
      get(target, property) {
        if (property === "update") {
          return () => {
            throw new RangeError(`SQL のパラメータ: ${ANSWER_PARTS.join("")}`);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const response = await handleChatRequest(broken, request(question()), deps);
    const events = await readEvents(response);
    await Promise.all(tasks);
    expect(events.at(-1)).toEqual({ type: "done", truncated: false });
    expect(logs).toEqual(["AI チャットの答えを記録できなかった RangeError"]);
  });
});
