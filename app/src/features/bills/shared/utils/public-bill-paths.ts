import type { RouteUrl } from "void/routes";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { formatAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import {
  billShareImagePath,
  sessionShareImagePath,
} from "#src/features/share-images/shared/utils/share-image-meta.ts";
import { FEED_PATH } from "#src/features/site-updates/shared/utils/feed-settings.ts";
import { getPublicPathsForBillThemes } from "#src/features/themes/shared/utils/public-theme-paths.ts";
import type { BillNumberSeries } from "../types/bill-values.ts";
import { formatBillSlug } from "./bill-slug.ts";

/** 公開ページの URL を決めるのに使う、議案と会期の値。 */
export type BillPathSource = {
  bill: { id: number; numberSeries: BillNumberSeries; number: number };
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
  /** 議案に付いているテーマの slug（テーマの一覧とテーマのページも消すため）。 */
  themeSlugs?: string[];
};

/** 会期の公開ページのパス（`/sessions/2026-11-regular`）。 */
export function getPublicSessionPath(
  session: BillPathSource["session"]
): RouteUrl {
  return `/sessions/${formatAssemblySessionSlug(session)}` as RouteUrl;
}

function billSlugOf(source: BillPathSource): string {
  return formatBillSlug({
    series: source.bill.numberSeries,
    number: source.bill.number,
  });
}

/** 議案の公開ページのパス（`/sessions/2026-11-regular/bills/governor-1`）。 */
export function getPublicBillPath(source: BillPathSource): RouteUrl {
  return `${getPublicSessionPath(source.session)}/bills/${billSlugOf(source)}` as RouteUrl;
}

/**
 * 議案を公開・更新・非公開にしたときに、キャッシュを消す公開ページのパス。
 * トップ（会期の状況・最近の議決・最近の更新）、更新情報のフィード、会期の一覧（件数）、
 * 会期のページ（議案の一覧）、議案の詳細と、その共有用の画像（件名が入る。非公開にしたら 404 にする）。
 * 議案にテーマが付いていれば（themeSlugs）、テーマの一覧とそのテーマのページも消す。
 * 解説の公開・更新・非公開、議決結果の反映、訂正の記録の追加でも、これで消す。
 * 公開ページを足して、議案の情報を載せたら、ここにも足す。
 * 絞り込みのクエリつきの一覧は、revalidate の秒数（5分）まで古いものが残ることがある。
 * 会期の共有用の画像は、会期の名前しか入らないので、ここでは消さない。
 */
export function getPublicPathsForBill(source: BillPathSource): RouteUrl[] {
  return [
    "/",
    FEED_PATH,
    "/sessions",
    getPublicSessionPath(source.session),
    getPublicBillPath(source),
    billShareImagePath(
      formatAssemblySessionSlug(source.session),
      billSlugOf(source)
    ),
    ...getPublicPathsForBillThemes(source.themeSlugs ?? []),
  ];
}

/** 複数の議案のパスを、重ならないようにまとめる。 */
export function getPublicPathsForBills(sources: BillPathSource[]): RouteUrl[] {
  return [...new Set(sources.flatMap(getPublicPathsForBill))];
}

/**
 * 会期そのもの（名称・開会日・閉会日）を変えたときに、キャッシュを消すパス。
 * 会期の共有用の画像（会期の名前が入る）と、更新情報のフィード（会期の名前が入る）も消す。
 * 議案の詳細とその画像にも会期の名前が出るが、数が多いので消さない
 * （revalidate の秒数で入れ替わる）。
 */
export function getPublicPathsForSession(
  session: BillPathSource["session"]
): RouteUrl[] {
  return [
    "/",
    FEED_PATH,
    "/sessions",
    getPublicSessionPath(session),
    sessionShareImagePath(formatAssemblySessionSlug(session)),
  ];
}
