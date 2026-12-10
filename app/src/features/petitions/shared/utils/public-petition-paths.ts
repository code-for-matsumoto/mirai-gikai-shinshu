import type { RouteUrl } from "void/routes";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { getPublicSessionPath } from "#src/features/bills/shared/utils/public-bill-paths.ts";
import type { PetitionKind } from "../types/petition-values.ts";
import { formatPetitionSlug } from "./petition-slug.ts";

/** 公開ページの URL を決めるのに使う、請願・陳情と会期の値。 */
export type PetitionPathSource = {
  petition: { id: number; kind: PetitionKind; number: number };
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
};

/** 会期の請願・陳情の一覧（`/sessions/2026-11-regular/petitions`）。 */
export function getPublicPetitionListPath(
  session: PetitionPathSource["session"]
): RouteUrl {
  return `${getPublicSessionPath(session)}/petitions` as RouteUrl;
}

/** 請願・陳情の公開ページ（`/sessions/2026-11-regular/petitions/chin-806`）。 */
export function getPublicPetitionPath(source: PetitionPathSource): RouteUrl {
  return `${getPublicPetitionListPath(source.session)}/${formatPetitionSlug(source.petition)}` as RouteUrl;
}

/**
 * 請願・陳情を公開・更新・非公開にしたときに、キャッシュを消す公開ページのパス。
 * 会期のページ（請願・陳情の件数）、会期の請願・陳情の一覧、その請願・陳情のページ。
 * 公開ページを足して、請願・陳情の情報を載せたら、ここにも足す。
 */
export function getPublicPathsForPetition(
  source: PetitionPathSource
): RouteUrl[] {
  return [
    getPublicSessionPath(source.session),
    getPublicPetitionListPath(source.session),
    getPublicPetitionPath(source),
  ];
}

/** 複数の請願・陳情のパスを、重ならないようにまとめる。 */
export function getPublicPathsForPetitions(
  sources: PetitionPathSource[]
): RouteUrl[] {
  return [...new Set(sources.flatMap(getPublicPathsForPetition))];
}
