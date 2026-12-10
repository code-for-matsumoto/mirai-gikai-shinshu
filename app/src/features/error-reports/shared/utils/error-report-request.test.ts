import { describe, expect, it } from "vitest";
import { checkReportRequest } from "./error-report-request.ts";

const URL_ = "https://example.org/api/error-reports";

function check(overrides: Partial<Parameters<typeof checkReportRequest>[0]>) {
  return checkReportRequest({
    url: URL_,
    origin: "https://example.org",
    contentType: "application/json",
    contentLength: "120",
    ...overrides,
  });
}

describe("checkReportRequest", () => {
  it("同じサイトから JSON で送られたものは通す", () => {
    expect(check({})).toEqual({ ok: true });
    expect(check({ contentType: "application/json; charset=utf-8" })).toEqual({
      ok: true,
    });
    expect(check({ contentLength: undefined })).toEqual({ ok: true });
  });

  it("ほかのサイトから・Origin のないものは断る", () => {
    expect(check({ origin: "https://evil.example" })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(check({ origin: "http://example.org" })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(check({ origin: undefined })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(check({ origin: "null" })).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it("フォームの送り方（JSON でないもの）は断る", () => {
    for (const contentType of [
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=x",
      "text/plain",
      undefined,
    ]) {
      expect(check({ contentType }), String(contentType)).toMatchObject({
        ok: false,
        status: 415,
      });
    }
  });

  it("大きすぎる本文は断る", () => {
    expect(check({ contentLength: String(17 * 1024) })).toMatchObject({
      ok: false,
      status: 413,
    });
  });
});
