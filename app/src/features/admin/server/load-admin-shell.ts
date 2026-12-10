import type { AuthUser } from "void/auth";
import { countPendingCandidates } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  describeNotice,
  type NoticeMessage,
} from "../shared/utils/admin-notice.ts";

/** 管理画面のどの画面にも出す値（案内の件数・操作のあとの知らせ）。 */
export type AdminShellData = {
  adminName: string;
  /** 2要素認証を有効にしていなければ、有効にするよう勧める表示を出す。 */
  twoFactorEnabled: boolean;
  pendingCandidates: number;
  notice: NoticeMessage | null;
};

/**
 * 管理画面の loader で、requireAdmin(c) のあとに呼ぶ。
 * query は、そのページの URL のクエリ（c.req.query()）。
 */
export async function loadAdminShell(
  db: Database,
  admin: Pick<AuthUser, "name" | "twoFactorEnabled">,
  query: Record<string, string>
): Promise<AdminShellData> {
  return {
    adminName: admin.name,
    twoFactorEnabled: admin.twoFactorEnabled === true,
    pendingCandidates: await countPendingCandidates(db),
    notice: describeNotice(query),
  };
}
