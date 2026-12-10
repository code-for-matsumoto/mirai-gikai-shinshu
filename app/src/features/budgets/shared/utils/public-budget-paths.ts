import type { RouteUrl } from "void/routes";
import {
  type AssemblySessionTerm,
  formatAssemblySessionSlug,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";

/** 当初予算の一覧のページ。 */
export const BUDGET_INDEX_PATH = "/budgets" as RouteUrl;

/** 年度の当初予算のページのパス（`/budgets/2026`）。URL は DB の id ではなく年度から作る。 */
export function getPublicBudgetPath(fiscalYear: number): RouteUrl {
  return `/budgets/${fiscalYear}` as RouteUrl;
}

/**
 * 当初予算を公開・更新・非公開にしたときに、キャッシュを消す公開ページのパス。
 * トップ（当初予算の欄）、当初予算の一覧、その年度のページ、結びつけた会期のページ
 * （「当初予算」の欄）。会期を付け替えたときは、前の会期と新しい会期の両方を渡す。
 * 更新情報のフィード（/feed.xml）には載せていないので消さない。
 */
export function getPublicPathsForBudget(source: {
  fiscalYear: number;
  sessions: AssemblySessionTerm[];
}): RouteUrl[] {
  return [
    ...new Set([
      "/" as RouteUrl,
      BUDGET_INDEX_PATH,
      getPublicBudgetPath(source.fiscalYear),
      ...source.sessions.map(
        (session) =>
          `/sessions/${formatAssemblySessionSlug(session)}` as RouteUrl
      ),
    ]),
  ];
}
