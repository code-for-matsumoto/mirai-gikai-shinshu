import type { RouteUrl } from "void/routes";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { getPublicSessionPath } from "#src/features/bills/shared/utils/public-bill-paths.ts";
import { memberHref } from "#src/features/roster/shared/utils/public-roster-paths.ts";

type SessionForPath = {
  id: number;
  kind: AssemblySessionKind;
  year: number;
  month: number;
};

/** 会期の発言通告のページのパス（`/sessions/2026-11-regular/questions`）。 */
export function getPublicQuestionNoticeListPath(
  session: SessionForPath
): RouteUrl {
  return `${getPublicSessionPath(session)}/questions` as RouteUrl;
}

/**
 * 発言通告の版を公開・非公開にしたときに、キャッシュを消す公開ページのパス。
 * 会期のページ（発言通告へのリンク）、会期の発言通告のページ、
 * 前の版と新しい版で結びつけた議員のページ（議員のページの「発言通告」）。
 * 発言通告を載せる公開ページを足したら、ここにも足す。
 */
export function getPublicQuestionNoticePaths(
  session: SessionForPath,
  memberSlugs: Iterable<string | null>
): RouteUrl[] {
  const members = [...new Set(memberSlugs)]
    .filter((slug): slug is string => slug !== null)
    .map((slug) => memberHref(slug) as RouteUrl);
  return [
    getPublicSessionPath(session),
    getPublicQuestionNoticeListPath(session),
    ...members,
  ];
}
