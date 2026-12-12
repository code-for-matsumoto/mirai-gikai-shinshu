import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 議案についての AI チャット（#36）。LLM は呼ばない。
// - 通しのテストの環境には LLM のキーがないので、公開ページに入力欄が出ないこと
// - API が、ほかのサイトから・キーのないときの質問を断り、Cookie を発行しないこと
// - 管理画面で、保存した会話を読めて、消せること（db/seed/sample-chats.ts の見本）
// 議案は db/seed/sample-bills.ts の令和8年11月定例会の第1号（公開している解説がある）。

const BILL_PAGE = "/sessions/2026-11-regular/bills/governor-1";
const CONVERSATION = "0f8e2b9c-3d4a-4b5c-8d6e-7f8091a2b3c4";
const SAMPLE_QUESTION = "【見本】この議案で、何が変わりますか？";

/**
 * キーがあるかを、形の違う本文で確かめる（キーがなければ 503、あれば本文を読んで 400）。
 * どちらでも LLM は呼ばない。
 */
async function chatIsAvailable(
  request: import("@playwright/test").APIRequestContext,
  baseURL: string | undefined
): Promise<boolean> {
  const probe = await request.post("/api/chat", {
    data: { pagePath: BILL_PAGE },
    headers: { Origin: baseURL ?? "" },
  });
  expect([400, 503]).toContain(probe.status());
  expect(probe.headers()["cache-control"]).toBe("no-store");
  return probe.status() === 400;
}

test("LLM のキーがないときは、公開ページに AI チャットの入力欄を出さず、Cookie も付けない", async ({
  page,
  request,
  baseURL,
}) => {
  const available = await chatIsAvailable(request, baseURL);
  const status = await request.get("/api/chat");
  expect(await status.json()).toEqual({ available });
  for (const path of [BILL_PAGE, "/"]) {
    const response = await page.goto(path);
    expect(
      await response?.headerValue("set-cookie"),
      "公開ページの応答に Set-Cookie が付いていない"
    ).toBeNull();
    await waitForHydration(page);
    const trigger = page.getByRole("button", {
      name: "わからないことを AI に質問する",
    });
    if (available) {
      // キーのある環境で動かしたとき（手元）。入力欄は出るが、ここでは質問を送らない。
      await expect(trigger).toBeVisible();
    } else {
      await expect(trigger).toHaveCount(0);
    }
  }
});

test("チャットの API は、ほかのサイトから・フォームの送り方のものを断り、Cookie を発行しない", async ({
  request,
  baseURL,
}) => {
  const payload = {
    pagePath: BILL_PAGE,
    conversationId: CONVERSATION,
    messages: [{ role: "user", content: "API のテスト" }],
  };
  const crossSite = await request.post("/api/chat", {
    data: payload,
    headers: { Origin: "https://evil.example" },
  });
  expect(crossSite.status()).toBe(403);
  expect(crossSite.headers()["set-cookie"]).toBeUndefined();

  const formPost = await request.post("/api/chat", {
    form: { pagePath: BILL_PAGE, question: "API のテスト" },
    headers: { Origin: baseURL ?? "" },
  });
  expect(formPost.status()).toBe(415);
  expect(formPost.headers()["set-cookie"]).toBeUndefined();
});

test("ログインしていないと、AI チャットの会話の画面はログイン画面に移り、本文を出さない", async ({
  page,
}) => {
  for (const path of [
    "/admin/chats",
    "/admin/chats/5a3c9e10-7b2d-4c8e-9f61-0d2e4b6a8c10",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByText(SAMPLE_QUESTION)).toHaveCount(0);
  }
});

test("管理画面で、保存した会話を文字のまま読み、会話を消せる（記録に本文を残さない）", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto("/admin/chats");
  const item = page.getByRole("listitem").filter({ hasText: SAMPLE_QUESTION });
  await item.getByRole("link", { name: /に始まった会話/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "AI チャットの会話"
  );
  await waitForHydration(page);
  // HTML として読ませず、URL らしい文字もリンクにしない。
  await expect(page.getByText("<b>太字</b>", { exact: false })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /example\.com\/sample/ })
  ).toHaveCount(0);
  await expect(page.getByText(/見本の事業の予算を増やす/)).toBeVisible();
  await checkAccessibility(page);

  // 上限で断った質問だけの会話を消す（ほかのテストが使う見本は残す）。
  await page.goto("/admin/chats");
  const refused = page
    .getByRole("listitem")
    .filter({ hasText: "【見本】上限で断られた質問です。" });
  await refused.getByRole("link", { name: /に始まった会話/ }).click();
  await waitForHydration(page);
  await page.getByRole("button", { name: "この会話を消す" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "消す", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/chats/);
  await expect(page.getByRole("status")).toContainText(
    "AI チャットの会話を消しました。"
  );
  await expect(page.getByText("【見本】上限で断られた質問です。")).toHaveCount(
    0
  );

  // 操作の記録には、議案と始まった日時だけが残り、質問の本文は残らない。
  await page.goto("/admin/audit-logs");
  const log = page
    .getByRole("listitem")
    .filter({ hasText: "AI チャットの会話を削除" });
  await expect(log).toHaveCount(1);
  await expect(log).toContainText("に始まったもの");
  await expect(page.getByText("上限で断られた質問")).toHaveCount(0);
});
