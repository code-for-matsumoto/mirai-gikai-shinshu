import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  buildChatMaterial,
  buildSiteChatMaterial,
} from "../../shared/utils/build-chat-prompt.ts";
import { parseReportablePagePath } from "#src/features/error-reports/shared/utils/report-page-path.ts";
import { loadChatTarget, loadSiteChatMaterial } from "./chat-material.ts";
import {
  CHAT_TEST_PAGES,
  DRAFT_MARKER,
  PUBLISHED_MARKER,
  seedChatBills,
} from "./fixtures/seed-chat-bills.ts";

function page(path: string) {
  const parsed = parseReportablePagePath(path);
  if (parsed === null) {
    throw new Error("議案のページのパスではない");
  }
  return parsed;
}

describe("loadChatTarget", () => {
  let testDb: TestDb;
  let withExplanationId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ withExplanationId } = await seedChatBills(testDb.db));
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開している議案の、公開した版の解説だけを材料にする（書きかけの版は入れない）", async () => {
    const target = await loadChatTarget(
      testDb.db,
      page(CHAT_TEST_PAGES.withExplanation)
    );
    expect(target?.billId).toBe(withExplanationId);
    expect(target?.material.explanations).toHaveLength(1);
    expect(target?.material.explanations[0]?.body).toBe(PUBLISHED_MARKER);
    const text = target ? buildChatMaterial(target.material).text : "";
    expect(text).toContain(PUBLISHED_MARKER);
    expect(text).not.toContain(DRAFT_MARKER);
  });

  it("下書きの議案は、解説を公開していても null", async () => {
    expect(
      await loadChatTarget(testDb.db, page(CHAT_TEST_PAGES.draftBill))
    ).toBeNull();
  });

  it("公開している解説がない議案は null（解説なし・解説が下書きだけ）", async () => {
    expect(
      await loadChatTarget(testDb.db, page(CHAT_TEST_PAGES.noExplanation))
    ).toBeNull();
    expect(
      await loadChatTarget(testDb.db, page(CHAT_TEST_PAGES.draftExplanation))
    ).toBeNull();
  });

  it("requireExplanation: false なら、解説のない議案も、議案の情報だけで返す（書きかけの版は入れない）", async () => {
    for (const path of [
      CHAT_TEST_PAGES.noExplanation,
      CHAT_TEST_PAGES.draftExplanation,
    ]) {
      const target = await loadChatTarget(testDb.db, page(path), {
        requireExplanation: false,
      });
      expect(target?.material.explanations).toEqual([]);
      expect(JSON.stringify(target)).not.toContain(DRAFT_MARKER);
    }
    expect(
      await loadChatTarget(testDb.db, page(CHAT_TEST_PAGES.draftBill), {
        requireExplanation: false,
      })
    ).toBeNull();
  });

  it("サイト全体の材料には、下書きの議案と書きかけの解説を入れない", async () => {
    const material = await loadSiteChatMaterial(testDb.db, "2026-12-12");
    const text = buildSiteChatMaterial(material).text;
    expect(text).toContain("## このサイトについて");
    expect(text).not.toContain(DRAFT_MARKER);
  });

  it("ない会期・ない議案は null", async () => {
    expect(
      await loadChatTarget(testDb.db, {
        sessionSlug: "2020-02-regular",
        billSlug: "governor-1",
      })
    ).toBeNull();
    expect(
      await loadChatTarget(testDb.db, {
        sessionSlug: "2026-11-regular",
        billSlug: "governor-99",
      })
    ).toBeNull();
  });
});
