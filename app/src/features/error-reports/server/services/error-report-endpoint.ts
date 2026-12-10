import type { Database } from "#src/lib/database.ts";
import {
  type ErrorReportResponse,
  readErrorReportInput,
} from "../../shared/utils/error-report-input.ts";
import { checkReportRequest } from "../../shared/utils/error-report-request.ts";
import {
  MAX_REPORT_REQUEST_BYTES,
  REPORT_BURST_WINDOW_MINUTES,
} from "../../shared/utils/error-report-settings.ts";
import { receiveErrorReport } from "./receive-error-report.ts";

export type ReportRequest = {
  url: string;
  origin: string | undefined;
  contentType: string | undefined;
  contentLength: string | undefined;
  /** 本文を読む。確かめが済んでから呼ぶ。 */
  readText: () => Promise<string>;
};

export type ReportResponse = {
  status: 200 | 400 | 403 | 404 | 413 | 415 | 429 | 500;
  body: ErrorReportResponse;
  /** 429 のとき、何秒後に送り直してよいか。 */
  retryAfterSeconds?: number;
};

/** エラーの記録に出すもの。種類だけで、文言（本文やパラメータが入りうる）は渡さない。 */
export type ReportErrorLogger = (message: string, errorName: string) => void;

const defaultLogger: ReportErrorLogger = (message, errorName) => {
  console.error(message, errorName);
};

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/**
 * 誤りの報告の API（POST /api/error-reports）の中身。routes/api/error-reports.ts から呼ぶ。
 *
 * 報告の本文は、ログにもエラーの応答にも出さない。DB のエラーの文言には、
 * ドライバが SQL のパラメータ（本文）を入れることがあるので、記録するのは
 * エラーの種類（name）だけにする。
 */
export async function handleErrorReportRequest(
  db: Database,
  request: ReportRequest,
  now: Date,
  logError: ReportErrorLogger = defaultLogger
): Promise<ReportResponse> {
  const check = checkReportRequest(request);
  if (!check.ok) {
    return {
      status: check.status,
      body: { ok: false, reason: check.reason },
    };
  }

  let json: unknown;
  try {
    const text = await request.readText();
    if (new TextEncoder().encode(text).length > MAX_REPORT_REQUEST_BYTES) {
      return { status: 413, body: { ok: false, reason: "unsupported" } };
    }
    json = JSON.parse(text);
  } catch {
    // 読めない JSON。文言は出さない（本文の一部が入るため）。
    return { status: 400, body: { ok: false, reason: "invalid" } };
  }

  const input = readErrorReportInput(json);
  if (!input.ok) {
    return input.reason === "invalid"
      ? {
          status: 400,
          body: { ok: false, reason: "invalid", errors: input.errors },
        }
      : { status: 404, body: { ok: false, reason: "page_not_found" } };
  }

  try {
    const outcome = await receiveErrorReport(db, input.value, now);
    switch (outcome) {
      case "stored":
      case "ignored":
        return { status: 200, body: { ok: true } };
      case "page_not_found":
        return { status: 404, body: { ok: false, reason: "page_not_found" } };
      case "busy":
        return {
          status: 429,
          body: { ok: false, reason: "busy" },
          retryAfterSeconds: REPORT_BURST_WINDOW_MINUTES * 60,
        };
    }
  } catch (error) {
    logError("誤りの報告を保存できなかった", errorName(error));
    return { status: 500, body: { ok: false, reason: "error" } };
  }
}
