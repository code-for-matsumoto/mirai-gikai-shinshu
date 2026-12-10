import { findAssemblySessionByTerm } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { parseAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import {
  type Bill,
  findBillByNumber,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { parseBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import type { Database } from "#src/lib/database.ts";
import { parseReportablePagePath } from "../../shared/utils/report-page-path.ts";

/** 報告されたページの議案（下書きも返す）。議案のページでなければ・なければ null。 */
export async function findReportedBill(
  db: Database,
  pagePath: string
): Promise<Bill | null> {
  const page = parseReportablePagePath(pagePath);
  if (page?.kind !== "bill") {
    return null;
  }
  const term = parseAssemblySessionSlug(page.sessionSlug);
  const numbered = parseBillSlug(page.billSlug);
  if (!term || !numbered) {
    return null;
  }
  const session = await findAssemblySessionByTerm(db, term);
  if (!session) {
    return null;
  }
  return findBillByNumber(db, {
    sessionId: session.id,
    numberSeries: numbered.series,
    number: numbered.number,
  });
}

/**
 * 報告を受け付けるページか。いま公開している議案のページだけ true。
 * 送られてきたパスが、実在する公開ページを指しているかを確かめるのに使う。
 */
export async function isReportablePage(
  db: Database,
  pagePath: string
): Promise<boolean> {
  const bill = await findReportedBill(db, pagePath);
  return bill?.publishStatus === "published";
}
