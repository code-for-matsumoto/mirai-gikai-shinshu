import { defineHandler } from "void";
import { db } from "void/db";
import { handleErrorReportRequest } from "#src/features/error-reports/server/services/error-report-endpoint.ts";

/**
 * 読んだ人からの誤りの報告を受け付ける（公開ページのフォームが送る）。
 * ログインは要らない。Cookie を読まず、付けない（セッションを作らない）。
 * 確かめること・返す値は src/features/error-reports/server/services/error-report-endpoint.ts。
 * 報告の本文は、ログにもエラーの応答にも出さない。
 */
export const POST = defineHandler(async (c) => {
  const result = await handleErrorReportRequest(
    db,
    {
      url: c.req.url,
      origin: c.req.header("origin"),
      contentType: c.req.header("content-type"),
      contentLength: c.req.header("content-length"),
      readText: () => c.req.text(),
    },
    new Date()
  );
  c.header("Cache-Control", "no-store");
  if (result.retryAfterSeconds !== undefined) {
    c.header("Retry-After", String(result.retryAfterSeconds));
  }
  return c.json(result.body, result.status);
});
