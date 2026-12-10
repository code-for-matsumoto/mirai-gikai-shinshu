import { routeUrl } from "void/routes";

/** 年度の当初予算のページ（`/budgets/2026`）。 */
export function budgetHref(fiscalYear: number) {
  return routeUrl("/budgets/[fiscalYear]", {
    params: { fiscalYear: String(fiscalYear) },
  });
}
