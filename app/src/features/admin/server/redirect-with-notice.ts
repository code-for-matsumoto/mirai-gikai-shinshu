import type { Context } from "hono";
import type { Href } from "void/routes";
import {
  type AdminNotice,
  toNoticeQuery,
} from "../shared/utils/admin-notice.ts";

/**
 * action のあと、管理画面のページに移り、操作の結果を知らせる。
 * 知らせは URL のクエリで渡す（JavaScript が動かないまま送ったときも同じに動く）。
 * keep には、移る先でも残したいクエリ（一覧の絞り込みなど）を渡す。
 */
export function redirectWithNotice(
  c: Context,
  path: string,
  notice: AdminNotice,
  keep: Record<string, string> = {}
): Response {
  const query = new URLSearchParams({ ...keep, ...toNoticeQuery(notice) });
  return c.redirect(`${path}?${query.toString()}` as Href);
}
