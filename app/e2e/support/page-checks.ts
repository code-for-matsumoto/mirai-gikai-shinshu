import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { SITE_NAME } from "#src/lib/site.ts";
import { expect } from "./fixtures.ts";

/** アクセシビリティの自動点検の対象。WCAG 2.1 の A と AA。 */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/**
 * 画面の JavaScript が動き出す（ハイドレーションが終わる）まで待つ。
 * React は、ハイドレーションした要素に `__reactFiber$...` のプロパティを付ける。
 * `<main>` に付いたら、ページの部品も動き出している。
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const main = document.querySelector("main");
    return (
      main !== null &&
      Object.keys(main).some((key) => key.startsWith("__reactFiber$"))
    );
  });
  // 描いた中身が画面に反映されるまで、1フレーム待つ。
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      })
  );
}

type PublicPage = {
  path: string;
  /** `<title>` の、サイト名より前の部分。 */
  title: string;
  /** ページの h1。1つだけあること。 */
  h1: string;
  /** 検索エンジンに載せないページ（検索の結果など）なら true。 */
  noindex?: boolean;
};

/**
 * 公開ページの共通の点検。ページを開き、次を確かめる。
 * - 200 で返り、`Set-Cookie` が付いていない（エッジキャッシュが効くように）
 * - `<html lang="ja">`。`noindex` は、指定したページ（検索の結果など）にだけ付いている
 * - タイトルと、h1 が1つだけあること
 * - 本文へスキップするリンクで、本文に移れること
 *
 * 公開ページを足したら、`public-pages.ts` に足す。
 */
export async function checkPublicPage(
  page: Page,
  { path, title, h1, noindex = false }: PublicPage
): Promise<void> {
  const response = await page.goto(path);
  expect(response, `${path} の応答`).not.toBeNull();
  if (response === null) {
    return;
  }
  expect(response.status()).toBe(200);
  expect(
    await response.headerValue("set-cookie"),
    "公開ページの応答に Set-Cookie が付いていない"
  ).toBeNull();

  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  const noindexMeta = page.locator('meta[name="robots"][content*="noindex"]');
  await expect(noindexMeta).toHaveCount(noindex ? 1 : 0);
  await expect(page).toHaveTitle(`${title} | ${SITE_NAME}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
}

/**
 * キーボードで最初に Tab を押すと「本文へスキップ」に止まり、
 * Enter で本文（`<main>`）に移ることを確かめる。
 */
export async function checkSkipLink(page: Page): Promise<void> {
  await waitForHydration(page);
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "本文へスキップ" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
}

/**
 * 開いているページを、axe で WCAG 2.1 の A・AA について点検する。
 * 指摘がないことを確かめる。指摘があれば、規則・重さ・場所を並べて失敗する。
 */
export async function checkAccessibility(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));
  expect(violations, "アクセシビリティの指摘がない").toEqual([]);
}
