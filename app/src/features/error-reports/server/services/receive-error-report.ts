import type { Database } from "#src/lib/database.ts";
import {
  decideReportIntake,
  intakeWindows,
} from "../../shared/utils/decide-report-intake.ts";
import type { ErrorReportInput } from "../../shared/utils/error-report-input.ts";
import {
  countReportsSince,
  hasSameReportSince,
  insertErrorReport,
} from "../repositories/error-report-repository.ts";
import { isReportablePage } from "./report-target.ts";

/**
 * - stored: 保存した
 * - ignored: 保存しなかったが、送った人には受け付けたと返す（decide-report-intake.ts）
 * - page_not_found: 報告を受け付けるページ（公開中の議案のページ）でない
 * - busy: サイト全体の上限に達した
 */
export type ReceiveOutcome = "stored" | "ignored" | "page_not_found" | "busy";

/**
 * 読んだ人からの誤りの報告を受け付ける（POST /api/error-reports）。
 * 入力の形は、呼ぶ前に readErrorReportInput で確かめておく。
 *
 * 連投は、送った人を見分けずに防ぐ（IP アドレスなどは使わない・持たない）。
 * 数えるのは保存した報告そのもの。確かめてから保存するまでの間に、ほかの報告が
 * 入ると、上限を少し超えることがある（上限の目的には差し支えない）。
 */
export async function receiveErrorReport(
  db: Database,
  input: ErrorReportInput,
  now: Date
): Promise<ReceiveOutcome> {
  if (!(await isReportablePage(db, input.pagePath))) {
    return "page_not_found";
  }
  const windows = intakeWindows(now);
  const [duplicate, recentCount, dailyCount] = await Promise.all([
    hasSameReportSince(db, {
      pagePath: input.pagePath,
      body: input.body,
      since: windows.duplicateSince,
    }),
    countReportsSince(db, windows.burstSince),
    countReportsSince(db, windows.daySince),
  ]);
  const intake = decideReportIntake({
    honeypotFilled: input.honeypotFilled,
    duplicate,
    recentCount,
    dailyCount,
  });
  if (intake === "ignore") {
    return "ignored";
  }
  if (intake === "busy") {
    return "busy";
  }
  await insertErrorReport(db, { pagePath: input.pagePath, body: input.body });
  return "stored";
}
