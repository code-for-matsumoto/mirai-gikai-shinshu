import { MAX_REPORT_REQUEST_BYTES } from "./error-report-settings.ts";

/*
 * 誤りの報告の API が、本文を読む前に確かめること。
 *
 * この API は Cookie を使わず、だれでも送れる。守りたいのは、ほかのサイトの
 * ページが、読む人のブラウザに報告を送らせること（CSRF）と、機械がフォームを
 * まねて大量に送ること。
 * - Content-Type は application/json だけ。ふつうのフォームの送信（ほかのサイトの
 *   `<form>` を含む）では送れず、ほかのサイトの JavaScript からは、事前の確認
 *   （CORS のプリフライト）に答えないので送れない
 * - Origin は、このサイトと同じであること。ブラウザは POST に Origin を付ける。
 *   付いていないもの（ブラウザでない送り手）も断る
 * - 大きすぎる本文は読まない
 */

export type RequestCheck =
  | { ok: true }
  | { ok: false; status: 403 | 413 | 415; reason: "forbidden" | "unsupported" };

export function checkReportRequest(
  request: {
    /** リクエストの URL（このサイトの origin を知るため）。 */
    url: string;
    origin: string | undefined;
    contentType: string | undefined;
    contentLength: string | undefined;
  },
  /** 本文の大きさの上限（バイト）。AI チャットの API も、この確かめを使う。 */
  maxBytes: number = MAX_REPORT_REQUEST_BYTES
): RequestCheck {
  const siteOrigin = new URL(request.url).origin;
  if (request.origin === undefined || request.origin !== siteOrigin) {
    return { ok: false, status: 403, reason: "forbidden" };
  }
  const mediaType = request.contentType?.split(";", 1)[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return { ok: false, status: 415, reason: "unsupported" };
  }
  if (
    request.contentLength !== undefined &&
    Number(request.contentLength) > maxBytes
  ) {
    return { ok: false, status: 413, reason: "unsupported" };
  }
  return { ok: true };
}
