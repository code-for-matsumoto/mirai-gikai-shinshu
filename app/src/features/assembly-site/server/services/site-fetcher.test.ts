import { describe, expect, it, vi } from "vitest";
import {
  isAssemblySiteUrl,
  SESSION_LIST_URL,
} from "../assembly-site-settings.ts";
import { createSiteFetcher } from "./site-fetcher.ts";

function respond(url: string): Response {
  const response = new Response("<html></html>", {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

describe("isAssemblySiteUrl", () => {
  it("県議会サイトの https の URL を認める", () => {
    expect(isAssemblySiteUrl(SESSION_LIST_URL)).toBe(true);
    expect(
      isAssemblySiteUrl("https://www.pref.nagano.lg.jp/gikai/giji/x.html")
    ).toBe(true);
  });

  it("ほかのホスト・http・URL でない文字列を認めない", () => {
    expect(isAssemblySiteUrl("https://nagano.gijiroku.com/voices/")).toBe(
      false
    );
    expect(isAssemblySiteUrl("https://pref.nagano.lg.jp.example.com/")).toBe(
      false
    );
    expect(isAssemblySiteUrl("http://www.pref.nagano.lg.jp/gikai/")).toBe(
      false
    );
    expect(isAssemblySiteUrl("/gikai/index.html")).toBe(false);
  });
});

describe("createSiteFetcher", () => {
  it("県議会サイトの URL を取得し、User-Agent を付ける", async () => {
    const fetchImpl = vi.fn(
      async (url: string | URL | Request, _init?: RequestInit) =>
        respond(String(url))
    );
    const fetchPage = createSiteFetcher(fetchImpl as typeof fetch);

    const page = await fetchPage(SESSION_LIST_URL);

    expect(page.status).toBe(200);
    expect(page.contentType).toBe("text/html; charset=utf-8");
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit | undefined;
    expect((init?.headers as Record<string, string>)["User-Agent"]).toContain(
      "mirai-gikai-shinshu"
    );
  });

  it("県議会サイトの外の URL は、通信せずに失敗にする", async () => {
    const fetchImpl = vi.fn();
    const fetchPage = createSiteFetcher(fetchImpl as typeof fetch);

    await expect(
      fetchPage("https://nagano.gijiroku.com/voices/")
    ).rejects.toThrow("県議会サイトの外");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("県議会サイトの外に転送されたら、中身を使わずに失敗にする", async () => {
    const fetchImpl = vi.fn(async () => respond("https://example.com/moved"));
    const fetchPage = createSiteFetcher(fetchImpl as typeof fetch);

    await expect(fetchPage(SESSION_LIST_URL)).rejects.toThrow("転送された");
  });
});
