import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 誤りの報告。公開ページのフォームから送り、管理画面で読んで対応済みにする流れと、
// 画面の JavaScript が動かないときのフォーム、API が断るもの。
// 議案は e2e/support/seed.ts の第912号（公開）を使う。

const BILL_PAGE = "/sessions/2020-08-extraordinary/bills/governor-912";

test("議案のページから誤りを知らせ、管理画面で読んで対応済みにする", async ({
  page,
}) => {
  await page.goto(BILL_PAGE);
  await waitForHydration(page);
  await page.getByText("報告のフォームを開く").click();
  const textarea = page.getByRole("textbox", {
    name: "どこが、どう違っていますか（必須）",
  });
  await expect(textarea).toBeVisible();
  await expect(page.getByText("個人の情報は書かないでください")).toBeVisible();

  // 空のまま送ると、送らずに誤りを出し、欄にフォーカスを戻す。
  await page.getByRole("button", { name: "送る" }).click();
  await expect(page.getByRole("alert")).toHaveText("入力を確かめてください。");
  await expect(textarea).toHaveAttribute("aria-invalid", "true");
  await expect(textarea).toBeFocused();

  const body =
    "通しのテストの報告: 件名の字が違います。\n根拠: https://example.com/e2e-source.pdf";
  await textarea.fill(body);
  const responsePromise = page.waitForResponse("**/api/error-reports");
  await page.getByRole("button", { name: "送る" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(
    await response.headerValue("set-cookie"),
    "報告の API の応答に Set-Cookie が付いていない"
  ).toBeNull();
  expect(response.request().headers().cookie).toBeUndefined();

  const done = page.getByRole("status").filter({ hasText: "受け付けました" });
  await expect(done).toBeVisible();
  await expect(done).toBeFocused();
  await checkAccessibility(page);

  // 管理画面: 一覧（未対応）に出て、1件の画面で本文を文字のまま読める。
  await signInAsAdmin(page);
  await expect(
    page.getByRole("link", { name: /誤りの報告.*件の未対応/ })
  ).toBeVisible();
  await page.goto("/admin/error-reports");
  const item = page
    .getByRole("listitem")
    .filter({ hasText: "通しのテストの報告: 件名の字が違います。" });
  await expect(item).toContainText(BILL_PAGE);
  await item.getByRole("link", { name: /報告 #\d+/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "誤りの報告 #"
  );
  await waitForHydration(page);
  const reportBody = page.locator("p", {
    hasText: "通しのテストの報告: 件名の字が違います。",
  });
  await expect(reportBody).toHaveText(body);
  // URL らしい文字もリンクにしない。
  await expect(page.getByRole("link", { name: /e2e-source\.pdf/ })).toHaveCount(
    0
  );
  await expect(
    page.getByRole("link", {
      name: "第912号 通しのテスト用の条例案（誤りの報告）",
    })
  ).toBeVisible();

  await page.getByRole("button", { name: "対応済みにする" }).click();
  await expect(page.getByRole("status")).toContainText(
    "報告を対応済みにしました。"
  );
  await expect(page.getByText("ローカル管理者が対応済みに")).toBeVisible();

  // 操作の記録には、対応済みにした事実だけが残り、本文は残らない。
  await page.goto("/admin/audit-logs?target=error_report");
  const log = page
    .getByRole("listitem")
    .filter({ hasText: "誤りの報告を対応済みに" });
  await expect(log).toHaveCount(1);
  await expect(log).toContainText(BILL_PAGE);
  await expect(page.getByText("件名の字が違います")).toHaveCount(0);
});

test.describe("画面の JavaScript が動かないとき", () => {
  test.use({ javaScriptEnabled: false });

  test("フォームは開けるが、送信のボタンは押せない（本文を URL に載せない）", async ({
    page,
  }) => {
    await page.goto(BILL_PAGE);
    await page.getByText("報告のフォームを開く").click();
    await expect(
      page.getByRole("textbox", { name: "どこが、どう違っていますか（必須）" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "送る" })).toBeDisabled();
  });
});

// 下書きの議案を断ることは、実物の D1 のテスト（error-report-endpoint.test.ts）で確かめている。
// ここでは、ほかのテストが公開の状態を変えない、ない議案を使う。
test("報告の API は、ほかのサイトから・フォームの送り方・公開していないページへのものを断る", async ({
  request,
  baseURL,
}) => {
  const payload = { pagePath: BILL_PAGE, body: "API のテスト" };
  const crossSite = await request.post("/api/error-reports", {
    data: payload,
    headers: { Origin: "https://evil.example" },
  });
  expect(crossSite.status()).toBe(403);
  expect(crossSite.headers()["set-cookie"]).toBeUndefined();

  const formPost = await request.post("/api/error-reports", {
    form: payload,
    headers: { Origin: baseURL ?? "" },
  });
  expect(formPost.status()).toBe(415);

  const missing = await request.post("/api/error-reports", {
    data: {
      pagePath: "/sessions/2020-08-extraordinary/bills/governor-999",
      body: "ない議案への報告",
    },
    headers: { Origin: baseURL ?? "" },
  });
  expect(missing.status()).toBe(404);
  expect(await missing.json()).toEqual({
    ok: false,
    reason: "page_not_found",
  });
});
