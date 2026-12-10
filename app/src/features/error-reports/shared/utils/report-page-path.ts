import { MAX_REPORT_PAGE_PATH_LENGTH } from "./error-report-settings.ts";

/*
 * 報告されたページのパス。送られてきた値をそのまま信じず、
 * サイトの中の、報告を受け付けるページのパスだけを通す。
 */

/** サイトの中のパスに使う文字（このサイトの公開ページの URL は ASCII だけで作る）。 */
const PATH_PATTERN = /^\/[A-Za-z0-9\-._~/]*$/;

/**
 * 送られてきたパスを整える。クエリ（`?`）と `#` から後ろは落とし、末尾の `/` を外す。
 * サイトの中のパス（`/` で始まり、`//` で始まらない）でなければ null。
 * `..` の区切り・使わない文字・長すぎるものも null。
 */
export function normalizeReportPagePath(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const path = raw.trim().split(/[?#]/, 1)[0] ?? "";
  if (
    path.length === 0 ||
    path.length > MAX_REPORT_PAGE_PATH_LENGTH ||
    path.startsWith("//") ||
    !PATH_PATTERN.test(path)
  ) {
    return null;
  }
  const segments = path.split("/").slice(1);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    return null;
  }
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/** 報告を受け付けるページ。いまは議案のページだけ。 */
export type ReportablePage = {
  kind: "bill";
  sessionSlug: string;
  billSlug: string;
};

const BILL_PAGE_PATTERN = /^\/sessions\/([a-z0-9-]+)\/bills\/([a-z0-9-]+)$/;

/**
 * 整えたパスが、報告を受け付けるページの形かを見る。違えば null。
 * そのページが実際に公開されているかは、DB で確かめる（report-target.ts）。
 * ほかの種類のページ（請願・陳情など）から受け付けるときは、ここに足す。
 */
export function parseReportablePagePath(path: string): ReportablePage | null {
  const bill = BILL_PAGE_PATTERN.exec(path);
  if (bill) {
    return { kind: "bill", sessionSlug: bill[1], billSlug: bill[2] };
  }
  return null;
}
