import type { APIRequestContext, Page } from "@playwright/test";
import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

// 更新情報のフィード（/feed.xml）と、ページからの案内（head の alternate・フッター・
// トップの「最近の更新」）。管理画面で解説を公開すると、フィードに出ること。
// 管理画面の流れは e2e/support/seed.ts の議案（第911号）を使う。

type ParsedFeed = {
  parseError: string | null;
  rootName: string | null;
  namespace: string | null;
  feedId: string | null;
  feedUpdated: string | null;
  selfHref: string | null;
  entries: { id: string; title: string; updated: string; href: string }[];
};

/** ブラウザの XML の読み取り（DOMParser）で、フィードを読む。 */
async function parseFeed(page: Page, xml: string): Promise<ParsedFeed> {
  return page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    const error = doc.querySelector("parsererror");
    const root = doc.documentElement;
    const child = (element: Element, name: string) =>
      Array.from(element.children).find((item) => item.localName === name) ??
      null;
    return {
      parseError: error ? (error.textContent ?? "parsererror") : null,
      rootName: root?.localName ?? null,
      namespace: root?.namespaceURI ?? null,
      feedId: child(root, "id")?.textContent ?? null,
      feedUpdated: child(root, "updated")?.textContent ?? null,
      selfHref:
        Array.from(root.children)
          .find(
            (item) =>
              item.localName === "link" && item.getAttribute("rel") === "self"
          )
          ?.getAttribute("href") ?? null,
      entries: Array.from(root.children)
        .filter((item) => item.localName === "entry")
        .map((entry) => ({
          id: child(entry, "id")?.textContent ?? "",
          title: child(entry, "title")?.textContent ?? "",
          updated: child(entry, "updated")?.textContent ?? "",
          href: child(entry, "link")?.getAttribute("href") ?? "",
        })),
    };
  }, xml);
}

async function fetchFeed(request: APIRequestContext) {
  const response = await request.get("/feed.xml");
  expect(response.status()).toBe(200);
  return response;
}

test("/feed.xml は Atom の XML を返し、Cookie を付けない", async ({
  page,
  request,
}) => {
  const response = await fetchFeed(request);
  expect(response.headers()["content-type"]).toBe(
    "application/atom+xml; charset=utf-8"
  );
  expect(response.headers()["set-cookie"]).toBeUndefined();

  const xml = await response.text();
  const feed = await parseFeed(page, xml);
  expect(feed.parseError).toBeNull();
  expect(feed.rootName).toBe("feed");
  expect(feed.namespace).toBe("http://www.w3.org/2005/Atom");
  expect(feed.feedId).toMatch(/^tag:/);
  expect(feed.feedUpdated).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  expect(feed.selfHref).toMatch(/\/feed\.xml$/);
  // 初期データ（db/seed/sample-explanations.ts）の公開した解説が出る。
  expect(feed.entries.map((entry) => entry.title)).toContain(
    "解説（ふつう）を公開：令和８年度長野県一般会計補正予算（第３号）案"
  );
  for (const entry of feed.entries) {
    expect(entry.id).toMatch(/^tag:/);
    expect(entry.href).toMatch(/^http:\/\/localhost:\d+\//);
  }
  // 公開中の議案（第905号）の、下書きの解説は出ない。
  expect(xml).not.toContain("通しのテスト用の解説の見出し（下書き）");
});

test("公開ページの head からフィードを見つけられ、フッターにもリンクがある", async ({
  page,
}) => {
  for (const path of ["/", "/sessions/2026-11-regular/bills/governor-1"]) {
    await page.goto(path);
    const alternate = page.locator(
      'head link[rel="alternate"][type="application/atom+xml"]'
    );
    await expect(alternate).toHaveCount(1);
    await expect(alternate).toHaveAttribute("href", "/feed.xml");
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: "更新情報（RSS）" })
    ).toHaveAttribute("href", "/feed.xml");
  }
});

test("トップに「最近の更新」が出て、項目とフィードへのリンクがある", async ({
  page,
}) => {
  await page.goto("/");
  await waitForHydration(page);
  const section = page.getByRole("region", { name: "最近の更新" });
  await expect(section).toBeVisible();
  const items = section.getByRole("listitem");
  expect(await items.count()).toBeGreaterThan(0);
  expect(await items.count()).toBeLessThanOrEqual(5);
  await expect(items.first().getByRole("link")).toHaveAttribute("href", /^\//);
  await expect(
    section.getByRole("link", { name: "更新情報を RSS（Atom）で受け取る" })
  ).toHaveAttribute("href", "/feed.xml");
});

test("管理画面で解説を公開すると、フィードに出る", async ({
  page,
  request,
}) => {
  const billTitle = "通しのテスト用の条例案（更新情報）";
  const entryTitle = `解説（ふつう）を公開：${billTitle}`;
  // 公開する前は出ない。
  const before = await parseFeed(page, await (await fetchFeed(request)).text());
  expect(before.entries.map((entry) => entry.title)).not.toContain(entryTitle);

  await signInAsAdmin(page);
  await page.goto("/admin/bills");
  await page.getByRole("link", { name: billTitle }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    billTitle
  );
  await waitForHydration(page);
  await page.getByRole("link", { name: /書く.*ふつう/ }).click();
  await expect(page).toHaveURL(/\/explanations\/standard$/);
  await waitForHydration(page);
  await page.getByLabel("見出し").fill("更新情報のテストの見出し & <記号>");
  await page.getByLabel("要約").fill("更新情報のテストの要約です。");
  await page
    .getByLabel("本文（Markdown）")
    .fill("更新情報のテストの本文です。");
  await page.getByLabel("どう作ったか").selectOption("human");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByRole("status")).toContainText("解説を保存しました。");

  const checkboxes = page.getByRole("checkbox");
  const total = await checkboxes.count();
  for (let index = 0; index < total; index += 1) {
    await checkboxes.nth(index).check();
  }
  await page.getByRole("button", { name: "「ふつう」を公開する" }).click();
  await expect(page.getByRole("status")).toContainText("解説を公開しました。");

  const response = await fetchFeed(request);
  const xml = await response.text();
  const after = await parseFeed(page, xml);
  expect(after.parseError).toBeNull();
  const published = after.entries.find((entry) => entry.title === entryTitle);
  expect(published, "公開した解説がフィードに出る").toBeDefined();
  expect(published?.href).toMatch(
    /\/sessions\/2020-08-extraordinary\/bills\/governor-911$/
  );
  // 見出しの記号は、実体参照になって XML を壊さない。
  expect(xml).toContain("更新情報のテストの見出し &amp; &lt;記号&gt;");
});
