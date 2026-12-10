import { expect, test } from "./support/fixtures.ts";
import { waitForHydration } from "./support/page-checks.ts";

const TERM = { slug: "keizoku-shinsa", term: "継続審査" };

test.describe("用語集", () => {
  test("目次から語に飛べる", async ({ page }) => {
    await page.goto("/glossary");
    await waitForHydration(page);
    const toc = page.getByRole("navigation", { name: "目次" });
    await toc.getByRole("link", { name: TERM.term, exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/glossary#${TERM.slug}$`));
    await expect(
      page.getByRole("heading", { level: 3, name: new RegExp(`^${TERM.term}`) })
    ).toBeInViewport();
  });

  test("語の URL を直接開くと、その語が見える位置に出る", async ({ page }) => {
    await page.goto(`/glossary#${TERM.slug}`);
    await waitForHydration(page);

    // ハイドレーションのあとも、位置が戻されていないこと。
    await expect(
      page.getByRole("heading", { level: 3, name: new RegExp(`^${TERM.term}`) })
    ).toBeInViewport();
    await expect(
      page.getByRole("navigation", { name: "目次" })
    ).not.toBeInViewport();
  });
});
