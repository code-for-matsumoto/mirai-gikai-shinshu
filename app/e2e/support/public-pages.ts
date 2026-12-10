import { POLICY_DOCUMENTS } from "#src/features/site-policies/shared/data/policy-documents.ts";
import { SITE_NAME } from "#src/lib/site.ts";

/**
 * 公開ページの一覧。ここに足すと、共通の点検（`public-pages.e2e.ts`）と
 * アクセシビリティの自動点検（`accessibility.e2e.ts`）の対象になる。
 * 議案のページのように、データで URL が決まるページは、
 * 初期データ（`db/seed.ts`）にあるものを1つ選んで足す。
 */
export const PUBLIC_PAGES = [
  { path: "/", title: "準備中", h1: SITE_NAME },
  { path: "/about", title: "このサイトについて", h1: "このサイトについて" },
  { path: "/glossary", title: "議会の用語集", h1: "議会の用語集" },
  // 規約・方針のページ（利用規約、プライバシーポリシーなど）。
  ...POLICY_DOCUMENTS.map((document) => ({
    path: document.path,
    title: document.title,
    h1: document.title,
  })),
];
