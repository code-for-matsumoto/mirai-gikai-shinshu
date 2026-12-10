import type { AuthUser } from "void/auth";
import { countPendingCandidates } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { countErrorReports } from "#src/features/error-reports/server/repositories/error-report-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  describeNotice,
  type NoticeMessage,
} from "../shared/utils/admin-notice.ts";

/** 管理画面のどの画面にも出す値（案内の件数・操作のあとの知らせ）。 */
export type AdminShellData = {
  adminName: string;
  pendingCandidates: number;
  /** 読んだ人からの誤りの報告のうち、未対応のものの数。 */
  openErrorReports: number;
  notice: NoticeMessage | null;
};

/**
 * 管理画面の loader で、requireAdmin(c) のあとに呼ぶ。
 * query は、そのページの URL のクエリ（c.req.query()）。
 */
export async function loadAdminShell(
  db: Database,
  admin: Pick<AuthUser, "name">,
  query: Record<string, string>
): Promise<AdminShellData> {
  const [pendingCandidates, openErrorReports] = await Promise.all([
    countPendingCandidates(db),
    countErrorReports(db, { status: "open" }),
  ]);
  return {
    adminName: admin.name,
    pendingCandidates,
    openErrorReports,
    notice: describeNotice(query),
  };
}
