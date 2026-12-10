import { z } from "zod";
import { BILL_KINDS, BILL_PUBLISH_STATUSES } from "../types/bill-values.ts";

/**
 * 管理画面の議案の一覧の絞り込み（URL のクエリ）。読めない値は「絞らない」にする
 * （手で URL を直したときに、画面をエラーにしないため）。
 */
export const billListQuerySchema = z.object({
  session: z.coerce.number().int().positive().optional().catch(undefined),
  status: z.enum(BILL_PUBLISH_STATUSES).optional().catch(undefined),
  kind: z.enum(BILL_KINDS).optional().catch(undefined),
  // 注目の議案だけ（`featured=1`）。
  featured: z.literal("1").optional().catch(undefined),
});

export type BillListQuery = z.output<typeof billListQuerySchema>;

/** 絞り込みを、URL のクエリ（文字列の組）に戻す。指定のない項目は入れない。 */
export function toBillListQuery(query: BillListQuery): Record<string, string> {
  const result: Record<string, string> = {};
  if (query.session !== undefined) result.session = String(query.session);
  if (query.status !== undefined) result.status = query.status;
  if (query.kind !== undefined) result.kind = query.kind;
  if (query.featured !== undefined) result.featured = query.featured;
  return result;
}
