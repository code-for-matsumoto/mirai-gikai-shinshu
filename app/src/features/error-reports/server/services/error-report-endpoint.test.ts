import { sql } from "void/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { REPORT_BURST_LIMIT } from "../../shared/utils/error-report-settings.ts";
import {
  countErrorReports,
  findErrorReportsForAdmin,
} from "../repositories/error-report-repository.ts";
import {
  handleErrorReportRequest,
  type ReportRequest,
} from "./error-report-endpoint.ts";
import { findReportedBill } from "./report-target.ts";

const SITE = "https://example.org";
const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const PUBLISHED_PAGE = "/sessions/2026-11-regular/bills/governor-1";
const DRAFT_PAGE = "/sessions/2026-11-regular/bills/governor-2";

function request(
  payload: unknown,
  overrides: Partial<ReportRequest> = {}
): ReportRequest {
  return {
    url: `${SITE}/api/error-reports`,
    origin: SITE,
    contentType: "application/json",
    contentLength: undefined,
    readText: async () =>
      typeof payload === "string" ? payload : JSON.stringify(payload),
    ...overrides,
  };
}

async function seedBills(db: TestDb["db"]) {
  const session = await createAssemblySession(db, {
    kind: "regular",
    year: 2026,
    month: 11,
    sourceUrl: SOURCE,
  });
  const published = await createBill(db, {
    sessionId: session.id,
    numberSeries: "governor",
    number: 1,
    title: "公開している議案",
    submitter: "governor",
    sourceUrl: SOURCE,
  });
  await updateBillPublishStatus(db, published.id, "published");
  await createBill(db, {
    sessionId: session.id,
    numberSeries: "governor",
    number: 2,
    title: "下書きの議案",
    submitter: "governor",
    sourceUrl: SOURCE,
  });
  return { publishedId: published.id };
}

describe("handleErrorReportRequest", () => {
  let testDb: TestDb;
  let publishedId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ publishedId } = await seedBills(testDb.db));
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開している議案のページへの報告を保存する。保存するのは本文とパスだけ", async () => {
    const now = new Date();
    const result = await handleErrorReportRequest(
      testDb.db,
      request({
        pagePath: `${PUBLISHED_PAGE}?from=share#bill-facts`,
        body: "総額が違います。\r\n根拠: https://example.com/budget.pdf",
        website: "",
      }),
      now
    );
    expect(result).toEqual({ status: 200, body: { ok: true } });
    const [report] = await findErrorReportsForAdmin(testDb.db, { limit: 1 });
    expect(report).toMatchObject({
      pagePath: PUBLISHED_PAGE,
      body: "総額が違います。\n根拠: https://example.com/budget.pdf",
      status: "open",
    });
    expect(Object.keys(report).sort()).toEqual(
      [
        "adminNote",
        "body",
        "createdAt",
        "id",
        "pagePath",
        "resolvedAt",
        "resolvedByName",
        "resolvedByUserId",
        "status",
      ].sort()
    );
  });

  it("同じ本文の二度目・ハニーポットが埋まったものは、保存せずに受け付けたと返す", async () => {
    const before = await countErrorReports(testDb.db);
    const now = new Date();
    const twice = await handleErrorReportRequest(
      testDb.db,
      request({
        pagePath: PUBLISHED_PAGE,
        body: "総額が違います。\n根拠: https://example.com/budget.pdf",
      }),
      now
    );
    expect(twice).toEqual({ status: 200, body: { ok: true } });
    const bot = await handleErrorReportRequest(
      testDb.db,
      request({
        pagePath: PUBLISHED_PAGE,
        body: "機械が書いた本文",
        website: "https://spam.example",
      }),
      now
    );
    expect(bot).toEqual({ status: 200, body: { ok: true } });
    expect(await countErrorReports(testDb.db)).toBe(before);
  });

  it("下書きの議案・ない議案・報告を受け付けないページは 404", async () => {
    const now = new Date();
    for (const pagePath of [
      DRAFT_PAGE,
      "/sessions/2026-11-regular/bills/governor-99",
      "/sessions/2026-11-regular",
      "/admin/bills/1",
      "https://evil.example/sessions/2026-11-regular/bills/governor-1",
    ]) {
      const result = await handleErrorReportRequest(
        testDb.db,
        request({ pagePath, body: "本文" }),
        now
      );
      expect(result, pagePath).toEqual({
        status: 404,
        body: { ok: false, reason: "page_not_found" },
      });
    }
  });

  it("入力の誤りは欄ごとの決まった文で返し、送られた本文を含めない", async () => {
    const now = new Date();
    const long = `秘密の本文${"あ".repeat(2000)}`;
    const result = await handleErrorReportRequest(
      testDb.db,
      request({ pagePath: PUBLISHED_PAGE, body: long }),
      now
    );
    expect(result.status).toBe(400);
    expect(JSON.stringify(result)).not.toContain("秘密の本文");
    expect(
      await handleErrorReportRequest(testDb.db, request("{not json"), now)
    ).toEqual({ status: 400, body: { ok: false, reason: "invalid" } });
  });

  it("ほかのサイトから・JSON でないもの・大きすぎるものは、本文を読まずに断る", async () => {
    const readText = vi.fn(async () => "{}");
    const now = new Date();
    expect(
      await handleErrorReportRequest(
        testDb.db,
        request({}, { origin: "https://evil.example", readText }),
        now
      )
    ).toMatchObject({ status: 403 });
    expect(
      await handleErrorReportRequest(
        testDb.db,
        request(
          {},
          { contentType: "application/x-www-form-urlencoded", readText }
        ),
        now
      )
    ).toMatchObject({ status: 415 });
    expect(
      await handleErrorReportRequest(
        testDb.db,
        request({}, { contentLength: "999999", readText }),
        now
      )
    ).toMatchObject({ status: 413 });
    expect(readText).not.toHaveBeenCalled();
  });

  it("サイト全体の短い時間の上限に達したら 429 で断る", async () => {
    const now = new Date();
    const already = await countErrorReports(testDb.db);
    for (let index = already; index < REPORT_BURST_LIMIT; index += 1) {
      const result = await handleErrorReportRequest(
        testDb.db,
        request({ pagePath: PUBLISHED_PAGE, body: `報告 ${index}` }),
        now
      );
      expect(result.status).toBe(200);
    }
    const over = await handleErrorReportRequest(
      testDb.db,
      request({ pagePath: PUBLISHED_PAGE, body: "上限を超えた報告" }),
      now
    );
    expect(over).toEqual({
      status: 429,
      body: { ok: false, reason: "busy" },
      retryAfterSeconds: 600,
    });
    expect(await countErrorReports(testDb.db)).toBe(REPORT_BURST_LIMIT);
  });

  it("報告された議案を、パスから引ける（管理画面のリンクに使う）", async () => {
    expect((await findReportedBill(testDb.db, PUBLISHED_PAGE))?.id).toBe(
      publishedId
    );
    expect((await findReportedBill(testDb.db, DRAFT_PAGE))?.publishStatus).toBe(
      "draft"
    );
    expect(await findReportedBill(testDb.db, "/sessions")).toBeNull();
  });
});

describe("handleErrorReportRequest（保存できなかったとき）", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
    await seedBills(testDb.db);
    // 保存に失敗させる（テーブルを消す）。
    await testDb.db.run(sql`drop table error_reports`);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("500 を返し、ログにも応答にも本文を出さない", async () => {
    const logError = vi.fn();
    const result = await handleErrorReportRequest(
      testDb.db,
      request({ pagePath: PUBLISHED_PAGE, body: "ログに出してはいけない本文" }),
      new Date(),
      logError
    );
    expect(result).toEqual({
      status: 500,
      body: { ok: false, reason: "error" },
    });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logError.mock.calls)).not.toContain(
      "ログに出してはいけない本文"
    );
  });
});
