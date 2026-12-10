import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FALLBACK_SHARE_IMAGE_PATH,
  renderShareImageResponse,
} from "./share-image-response.ts";

describe("renderShareImageResponse", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // テストの中には Browser Run がないので、描くのに失敗する。
  // 上限に当たったときと同じく、サイト共通の画像へ転送することを確かめる。
  it("描けなければ、サイト共通の画像へ転送し、キャッシュさせない", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const response = await renderShareImageResponse(
      { eyebrow: "令和8年11月定例会 第1号", title: "下書きではない件名" },
      "https://example.com/og/sessions/2026-11-regular/bills/governor-1"
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `https://example.com${FALLBACK_SHARE_IMAGE_PATH}`
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    // 件名は、ログに出さない。
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain(
      "下書きではない件名"
    );
  });
});
