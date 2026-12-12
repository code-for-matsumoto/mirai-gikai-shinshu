import { describe, expect, it } from "vitest";
import { parseChatPagePath } from "./chat-page.ts";

describe("parseChatPagePath", () => {
  it("議案のページは、その議案を材料にする", () => {
    expect(
      parseChatPagePath("/sessions/2026-11-regular/bills/governor-1")
    ).toEqual({
      kind: "bill",
      sessionSlug: "2026-11-regular",
      billSlug: "governor-1",
    });
  });

  it("そのほかの公開ページは、サイト全体の材料にする", () => {
    for (const path of [
      "/",
      "/sessions/2026-11-regular",
      "/glossary",
      "/themes/childcare",
    ]) {
      expect(parseChatPagePath(path)).toEqual({ kind: "site" });
    }
  });

  it("管理画面・プレビュー・API・画像・インタビューのページでは出さない", () => {
    for (const path of [
      "/admin",
      "/admin/bills/1",
      "/preview/bills/abc",
      "/api/chat",
      "/og/sessions/2026-11-regular",
      "/sessions/2026-11-regular/bills/governor-1/interview",
      "/sessions/2026-11-regular/bills/governor-1/interview/report",
      "sessions",
    ]) {
      expect(parseChatPagePath(path)).toBeNull();
    }
  });
});
