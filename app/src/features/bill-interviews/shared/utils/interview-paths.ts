import { type RouteUrl, routeUrl } from "void/routes";
import {
  type BillPathSource,
  getPublicBillPath,
} from "#src/features/bills/shared/utils/public-bill-paths.ts";

/** インタビューのページ（`/sessions/2026-11-regular/bills/governor-1/interview`）。 */
export function interviewHref(sessionSlug: string, billSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/bills/[billSlug]/interview", {
    params: { sessionSlug, billSlug },
  });
}

/** インタビューの集計レポートのページ（`/sessions/2026-11-regular/bills/governor-1/interview/report`）。 */
export function interviewReportHref(sessionSlug: string, billSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/bills/[billSlug]/interview/report", {
    params: { sessionSlug, billSlug },
  });
}

/**
 * インタビューを開く・閉じる・設定を直す・サイト全体の受け付けを止める／再開する・
 * レポートを公開する／更新する／非公開にするときに、キャッシュを消す公開ページのパス。
 * 議案のページ（入口とレポートへのリンク）、インタビューのページ、レポートのページ
 * （受け付けているかを出す）。回答を受け付けても、公開ページは変わらないので消さない。
 */
export function getPublicPathsForInterview(source: BillPathSource): RouteUrl[] {
  const billPath = getPublicBillPath(source);
  return [
    billPath,
    `${billPath}/interview` as RouteUrl,
    `${billPath}/interview/report` as RouteUrl,
  ];
}

/** 複数のインタビューのパスを、重ならないようにまとめる。 */
export function getPublicPathsForInterviews(
  sources: BillPathSource[]
): RouteUrl[] {
  return [...new Set(sources.flatMap(getPublicPathsForInterview))];
}
