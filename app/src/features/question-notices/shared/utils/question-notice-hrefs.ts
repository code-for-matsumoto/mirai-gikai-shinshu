import { routeUrl } from "void/routes";
import { questionDayAnchor } from "./question-notice-views.ts";

/** 会期の発言通告のページ（`/sessions/2026-11-regular/questions`）。 */
export function questionNoticeListHref(sessionSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/questions", {
    params: { sessionSlug },
  });
}

/** 会期の発言通告のページの、その日の位置（`…/questions#day-2026-12-01`）。 */
export function questionNoticeDayHref(sessionSlug: string, date: string) {
  return routeUrl("/sessions/[sessionSlug]/questions", {
    params: { sessionSlug },
    hash: questionDayAnchor(date),
  });
}
