import { z } from "zod";
import { MAX_REPORT_BODY_LENGTH } from "./error-report-settings.ts";
import { normalizeReportPagePath } from "./report-page-path.ts";

/*
 * 誤りの報告の API（POST /api/error-reports）に送る値と、返す値。
 * 公開ページのフォーム（ブラウザ）と、API（サーバー）の両方で使う。
 *
 * 報告の本文は、ログ・エラーの文言に出さない。入力の誤りの知らせは、
 * ここに書いた決まった文だけにし、送られてきた値を含めない。
 */

/** フォームの欄の名前。 */
export const REPORT_BODY_FIELD = "body";
/**
 * 人には見えない欄（ハニーポット）。人は空のまま送る。入っていたら、
 * 機械が欄を埋めて送ったものとして、保存せずに受け付けたことにする。
 */
export const REPORT_HONEYPOT_FIELD = "website";

export const REPORT_BODY_REQUIRED_MESSAGE =
  "どこが、どう違っているかを書いてください";
export const REPORT_BODY_TOO_LONG_MESSAGE = `${MAX_REPORT_BODY_LENGTH}文字までにしてください`;

/** 改行を LF にそろえる（ブラウザはフォームの改行を CRLF で送る）。 */
function normalizeNewlines(value: unknown): unknown {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value;
}

/** 本文の決まり。フォームで送る前にも、API で受けたときにも確かめる。 */
export const reportBodySchema = z.preprocess(
  normalizeNewlines,
  z
    .string({ error: REPORT_BODY_REQUIRED_MESSAGE })
    .trim()
    .min(1, { error: REPORT_BODY_REQUIRED_MESSAGE })
    .max(MAX_REPORT_BODY_LENGTH, { error: REPORT_BODY_TOO_LONG_MESSAGE })
);

export type ErrorReportInput = {
  pagePath: string;
  body: string;
  /** ハニーポットの欄に何か入っていたか。 */
  honeypotFilled: boolean;
};

export type ReadInputResult =
  | { ok: true; value: ErrorReportInput }
  | { ok: false; reason: "invalid"; errors: ReportFieldErrors }
  | { ok: false; reason: "page_not_found" };

export type ReportFieldErrors = Partial<
  Record<typeof REPORT_BODY_FIELD, string>
>;

/**
 * API に送られてきた JSON を読む。本文の誤りは欄ごとの決まった文で返す。
 * ページのパスが読めなければ page_not_found（フォームから送ればふつうは起きない）。
 */
export function readErrorReportInput(json: unknown): ReadInputResult {
  const record =
    typeof json === "object" && json !== null && !Array.isArray(json)
      ? (json as Record<string, unknown>)
      : {};
  const pagePath = normalizeReportPagePath(record.pagePath);
  if (pagePath === null) {
    return { ok: false, reason: "page_not_found" };
  }
  const body = reportBodySchema.safeParse(record[REPORT_BODY_FIELD]);
  if (!body.success) {
    // zod の誤りの文は、上で決めた文だけ（送られた値を含まない）。
    return {
      ok: false,
      reason: "invalid",
      errors: {
        [REPORT_BODY_FIELD]:
          body.error.issues[0]?.message ?? REPORT_BODY_REQUIRED_MESSAGE,
      },
    };
  }
  const honeypot = record[REPORT_HONEYPOT_FIELD];
  return {
    ok: true,
    value: {
      pagePath,
      body: body.data,
      honeypotFilled: typeof honeypot === "string" && honeypot.trim() !== "",
    },
  };
}

/** API が返す値。報告の本文は返さない。 */
export type ErrorReportResponse =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "invalid"
        | "page_not_found"
        | "busy"
        | "forbidden"
        | "unsupported"
        | "error";
      errors?: ReportFieldErrors;
    };

/** 送れなかったときに、フォームの上に出す文。 */
export function describeReportFailure(
  reason: Exclude<ErrorReportResponse, { ok: true }>["reason"] | "network"
): string {
  switch (reason) {
    case "invalid":
      return "入力を確かめてください。";
    case "page_not_found":
      return "このページへの報告は受け付けられませんでした。ページが非公開になったかもしれません。ページを読み込み直してください。";
    case "busy":
      return "いま報告が多く、受け付けられませんでした。時間をおいて、もう一度送ってください。";
    case "network":
      return "送れませんでした。通信の状態を確かめて、もう一度送ってください。";
    case "forbidden":
    case "unsupported":
    case "error":
      return "送れませんでした。時間をおいて、もう一度送ってください。";
  }
}
