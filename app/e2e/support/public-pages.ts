import { POLICY_DOCUMENTS } from "#src/features/site-policies/shared/data/policy-documents.ts";
import { SITE_NAME } from "#src/lib/site.ts";

/**
 * 公開ページの一覧。ここに足すと、共通の点検（`public-pages.e2e.ts`）と
 * アクセシビリティの自動点検（`accessibility.e2e.ts`）の対象になる。
 * 議案のページのように、データで URL が決まるページは、
 * 初期データ（`db/seed/sample-bills.ts`・`db/seed/sample-roster.ts`）にあるものを選んで足す。
 */
export const PUBLIC_PAGES = [
  { path: "/", title: "長野県議会の議案を、わかりやすく", h1: SITE_NAME },
  {
    path: "/sessions",
    title: "定例会・臨時会の一覧",
    h1: "定例会・臨時会の一覧",
  },
  // 会期のページ（令和8年11月定例会）。絞り込みつきも見る。
  {
    path: "/sessions/2026-11-regular",
    title: "令和8年11月定例会の議案",
    h1: "令和8年11月定例会",
  },
  {
    path: "/sessions/2026-11-regular?kind=ordinance&result=pending",
    title: "令和8年11月定例会の議案",
    h1: "令和8年11月定例会",
  },
  // 議案の詳細。審議中（11月 第1号）と、議決済み（9月 第14号・継続審査）。
  {
    path: "/sessions/2026-11-regular/bills/governor-1",
    title:
      "令和８年度長野県一般会計補正予算（第３号）案（令和8年11月定例会 第1号）",
    h1: "令和８年度長野県一般会計補正予算（第３号）案",
  },
  {
    path: "/sessions/2026-09-regular/bills/governor-14",
    title:
      "令和７年度長野県一般会計及び特別会計の決算の認定について（令和8年9月定例会 第14号）",
    h1: "令和７年度長野県一般会計及び特別会計の決算の認定について",
  },
  // AI インタビューのページ（11月 第1号。開いたインタビューの見本。db/seed/sample-interviews.ts）。
  {
    path: "/sessions/2026-11-regular/bills/governor-1/interview",
    title:
      "AI インタビュー：令和８年度長野県一般会計補正予算（第３号）案（令和8年11月定例会 第1号）",
    h1: "AI インタビュー：令和８年度長野県一般会計補正予算（第３号）案",
  },
  // AI インタビューのレポートのページ（11月 第1号。公開したレポートの見本）。
  {
    path: "/sessions/2026-11-regular/bills/governor-1/interview/report",
    title:
      "AI インタビューのレポート：令和８年度長野県一般会計補正予算（第３号）案（令和8年11月定例会 第1号）",
    h1: "AI インタビューのレポート：令和８年度長野県一般会計補正予算（第３号）案",
  },
  // 請願・陳情（架空のもの。db/seed/sample-petitions.ts）。審査中（11月 陳第9001号）と、
  // 結果が出たもの（9月 請第9101号・採択）。
  {
    path: "/sessions/2026-11-regular/petitions",
    title: "令和8年11月定例会の請願・陳情",
    h1: "令和8年11月定例会の請願・陳情",
  },
  {
    path: "/sessions/2026-11-regular/petitions/chin-9001",
    title:
      "見本地域の路線バスの運行の維持について（令和8年11月定例会 陳第9001号）",
    h1: "見本地域の路線バスの運行の維持について",
  },
  {
    path: "/sessions/2026-09-regular/petitions/sei-9101",
    title: "見本の私学への助成の充実について（令和8年9月定例会 請第9101号）",
    h1: "見本の私学への助成の充実について",
  },
  // 発言通告（架空の名簿の議員のもの。db/seed/sample-question-notices.ts）。
  {
    path: "/sessions/2026-11-regular/questions",
    title: "令和8年11月定例会の発言通告",
    h1: "令和8年11月定例会の発言通告",
  },
  // 名簿のページ。議員は、架空の名簿（db/seed/sample-roster.ts）の見本 太郎。
  { path: "/factions", title: "会派の一覧", h1: "会派の一覧" },
  { path: "/members", title: "議員の一覧", h1: "議員の一覧" },
  {
    path: "/members/mihon-tarou",
    title: "見本 太郎（長野県議会議員）",
    h1: "見本 太郎",
  },
  { path: "/committees", title: "委員会の一覧", h1: "委員会の一覧" },
  // 当初予算（数字は架空のもの。db/seed/sample-budgets.ts）。
  { path: "/budgets", title: "当初予算", h1: "当初予算" },
  {
    path: "/budgets/2026",
    title: "令和8年度の当初予算",
    h1: "令和8年度の当初予算案",
  },
  // テーマ（初期のテーマは、マイグレーションが入れる）と検索。
  { path: "/themes", title: "テーマから探す", h1: "テーマから探す" },
  {
    path: "/themes/childcare",
    title: "子育てに関わる議案",
    h1: "子育てに関わる議案",
  },
  {
    path: "/search",
    title: "議案を探す",
    h1: "議案を探す",
    noindex: true,
  },
  {
    path: "/search?q=予算",
    title: "「予算」の検索結果",
    h1: "「予算」の検索結果",
    noindex: true,
  },
  {
    path: "/search?q=見つからないことば",
    title: "「見つからないことば」の検索結果",
    h1: "「見つからないことば」の検索結果",
    noindex: true,
  },
  { path: "/about", title: "このサイトについて", h1: "このサイトについて" },
  { path: "/glossary", title: "議会の用語集", h1: "議会の用語集" },
  // 規約・方針のページ（利用規約、プライバシーポリシーなど）。
  ...POLICY_DOCUMENTS.map((document) => ({
    path: document.path,
    title: document.title,
    h1: document.title,
  })),
];
