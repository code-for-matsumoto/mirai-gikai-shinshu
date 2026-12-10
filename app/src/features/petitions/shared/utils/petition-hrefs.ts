import { routeUrl } from "void/routes";

/** 会期の請願・陳情の一覧（`/sessions/2026-11-regular/petitions`）。 */
export function petitionListHref(sessionSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/petitions", {
    params: { sessionSlug },
  });
}

/** 請願・陳情の1件のページ（`/sessions/2026-11-regular/petitions/chin-806`）。 */
export function petitionHref(sessionSlug: string, petitionSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/petitions/[petitionSlug]", {
    params: { sessionSlug, petitionSlug },
  });
}
