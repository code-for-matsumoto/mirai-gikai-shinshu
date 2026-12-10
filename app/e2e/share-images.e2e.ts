import { expect, test } from "./support/fixtures.ts";

// 共有用の画像（og:image）。初期データ（db/seed/sample-bills.ts）を使う。
// 画像は void/image が手元の Chromium で描く（初回は、Void がブラウザを取りに行く）。

const NOVEMBER = "/sessions/2026-11-regular";

for (const path of [
  NOVEMBER,
  `${NOVEMBER}/bills/governor-1`,
  "/themes/childcare",
]) {
  test(`${path} の og:image は、件名入りの PNG を返す`, async ({
    page,
    request,
  }) => {
    await page.goto(path);
    const imageUrl = await page
      .locator('meta[property="og:image"]')
      .getAttribute("content");
    // SNS が取りに行けるよう、絶対 URL にする。サイト共通の画像ではない。
    expect(imageUrl).toMatch(`/og${path}`);
    expect(imageUrl).toMatch(/^https?:\/\/[^/]+\/og\//);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image"
    );
    await expect(
      page.locator('meta[property="og:image:width"]')
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[property="og:image:height"]')
    ).toHaveAttribute("content", "630");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      "content",
      /.+/
    );

    // 描けなかったときの転送（サイト共通の画像）で通らないよう、転送を追わない。
    const response = await request.get(imageUrl ?? "", { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    const body = await response.body();
    // PNG の先頭の印と、画像の大きさ（IHDR の幅と高さ）。
    expect(body.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    expect(body.readUInt32BE(16)).toBe(1200);
    expect(body.readUInt32BE(20)).toBe(630);
  });
}

test("トップの og:image は、サイト共通の画像のまま", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/ogp\.png$/
  );
});

test.describe("下書き・ない議案の画像", () => {
  for (const path of [
    // 下書きの議案（令和8年11月定例会 報第8号）。
    `/og${NOVEMBER}/bills/report-8`,
    `/og${NOVEMBER}/bills/governor-999`,
    "/og/sessions/2026-12-regular",
    "/og/sessions/not-a-session",
    "/og/themes/no-such-theme",
  ]) {
    test(`${path} は 404 で、画像を返さない`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
      expect(response.headers()["content-type"]).not.toBe("image/png");
      // 下書きの議案の件名が、応答に出ない。
      expect(await response.text()).not.toContain(
        "総合教育センター敷地内の事故"
      );
    });
  }
});
