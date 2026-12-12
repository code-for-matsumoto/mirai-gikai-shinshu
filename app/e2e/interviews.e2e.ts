import type { APIRequestContext, Page } from "@playwright/test";
import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 議案についての AI インタビュー（#88）。LLM は呼ばない。
// - 次の質問と要約の API は、ブラウザの中で差し替える（page.route）。「送る」は実物の API に送る
//   （通しのテストの環境には LLM のキーがないので、送ったあとの AI の確認は呼ばずに「失敗」になる）
// - 議案は、db/seed/sample-interviews.ts で開いてある令和8年11月定例会の第1号と、
//   e2e/support/seed.ts の閉じたインタビューの議案（第915号）

const BILL_PAGE = "/sessions/2026-11-regular/bills/governor-1";
const INTERVIEW_PAGE = `${BILL_PAGE}/interview`;
const CLOSED_BILL_PAGE = "/sessions/2020-08-extraordinary/bills/governor-915";
/** 通しのテストで書く答えと要約の目印。操作の記録に出ないことを確かめる。 */
const ANSWER = "通しのテストの答え";
const SUMMARY =
  "【通しのテスト】見本の手数料が上がると、通う回数を減らすと答えた。";

/**
 * キーがあるかを、形の違う本文で確かめる（キーがなければ 503、あれば本文を読んで 400）。
 * どちらでも LLM は呼ばない。
 */
async function interviewAiIsAvailable(
  request: APIRequestContext,
  baseURL: string | undefined
): Promise<boolean> {
  const probe = await request.post("/api/interview/next", {
    data: { pagePath: BILL_PAGE },
    headers: { Origin: baseURL ?? "" },
  });
  expect([400, 503]).toContain(probe.status());
  expect(probe.headers()["cache-control"]).toBe("no-store");
  return probe.status() === 400;
}

/** 次の質問と要約の API を差し替える。質問の数を数えて返す。 */
async function routeInterviewAi(page: Page) {
  const calls = { next: 0, summary: 0 };
  await page.route("**/api/interview/next", async (route) => {
    calls.next += 1;
    const body = route.request().postDataJSON() as {
      transcript: { role: string }[];
    };
    const answers = body.transcript.filter(
      (turn) => turn.role === "participant"
    ).length;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        kind: "question",
        question: `通しのテストの質問${answers + 1}：ふだん、どのように使っていますか？`,
      }),
    });
  });
  await page.route("**/api/interview/summary", async (route) => {
    calls.summary += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, summary: SUMMARY }),
    });
  });
  return calls;
}

test("インタビューのページ: 同意のチェックがないと始められず、Cookie を付けない", async ({
  page,
}) => {
  const calls = await routeInterviewAi(page);
  const response = await page.goto(INTERVIEW_PAGE);
  expect(
    await response?.headerValue("set-cookie"),
    "インタビューのページの応答に Set-Cookie が付いていない"
  ).toBeNull();
  await waitForHydration(page);
  await expect(
    page.getByRole("heading", { name: "このインタビューで聞きたいこと" })
  ).toBeVisible();
  await page.getByRole("button", { name: "同意して始める" }).click();
  await expect(
    page.getByText("始めるには、上のことに同意するチェックを入れてください")
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "上のことを読み、同意します" })
  ).toBeFocused();
  expect(calls.next).toBe(0);
});

test("インタビューのページ: 答えて、まとめを確かめ、送ると受け付けられ、管理画面でレポートに含められる", async ({
  page,
  request,
  baseURL,
}) => {
  test.skip(
    await interviewAiIsAvailable(request, baseURL),
    "LLM のキーがある環境では、送ったあとの AI の確認が実際に呼ばれるので流さない"
  );
  const calls = await routeInterviewAi(page);
  await page.goto(INTERVIEW_PAGE);
  await waitForHydration(page);
  await page
    .getByRole("checkbox", { name: "上のことを読み、同意します" })
    .check();
  await page
    .getByRole("radio", { name: "長野県に住む・通う一人として関心がある" })
    .check();
  await page.getByRole("button", { name: "同意して始める" }).click();

  const answer = page.getByRole("textbox", { name: "あなたの答え" });
  for (let index = 1; index <= 5; index++) {
    await expect(answer).toBeFocused();
    // 空のまま送ると、欄の下に知らせる（API に送らない）。
    if (index === 1) {
      await page.getByRole("button", { name: "答える" }).click();
      await expect(page.getByRole("alert")).toHaveText("答えを書いてください");
      await expect(answer).toHaveAttribute("aria-invalid", "true");
    }
    await answer.fill(`${ANSWER}${index}`);
    await page.getByRole("button", { name: "答える" }).click();
    await expect(
      page.getByText(`通しのテストの質問${index + 1}：`)
    ).toBeVisible();
  }
  expect(calls.next).toBe(6);

  await page
    .getByRole("button", { name: "ここで終えて、まとめに進む" })
    .click();
  await expect(
    page.getByRole("heading", { name: "AI がまとめた、あなたの答え" })
  ).toBeFocused();
  await expect(page.getByText(SUMMARY)).toBeVisible();
  // 答えている途中の質問（6問め）は、送る対話に入れない。
  const submitted = page.waitForRequest("**/api/interview/submit");
  await page.getByRole("button", { name: "送る", exact: true }).click();
  const body = (await submitted).postDataJSON() as {
    transcript: unknown[];
    stance: string;
  };
  expect(body.transcript).toHaveLength(10);
  expect(body.stance).toBe("resident");
  await expect(
    page.getByRole("heading", { name: "受け付けました" })
  ).toBeFocused();
  await expect(page.getByText(`${ANSWER}1`)).toHaveCount(0);

  // 管理画面で、確認待ちの回答を開き、レポートに含める。
  await signInAsAdmin(page);
  await page.goto("/admin/interviews");
  await page.getByRole("link", { name: /令和8年11月定例会 第1号/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "AI インタビュー"
  );
  const item = page.getByRole("listitem").filter({ hasText: SUMMARY });
  await expect(item).toContainText("確認待ち");
  await expect(item).toContainText("失敗");
  await item.getByRole("link", { name: /回答 #\d+/ }).click();
  await waitForHydration(page);
  // 対話は文字のまま出す。
  await expect(page.getByText(`${ANSWER}5`)).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole("button", { name: "含める", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "回答を、レポートに含めるとしました。"
  );

  // 操作の記録には、回答の番号と日時だけが残り、答えと要約の本文は残らない。
  await page.goto("/admin/audit-logs");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "インタビューの回答をレポートに含める" })
      .first()
  ).toContainText("に受け付け");
  await expect(page.getByText(ANSWER)).toHaveCount(0);
  await expect(page.getByText("通う回数を減らす")).toHaveCount(0);
});

test("管理画面でインタビューを開くと、議案のページに入口が出る", async ({
  page,
}) => {
  await page.goto(CLOSED_BILL_PAGE);
  await expect(
    page.getByRole("link", { name: "インタビューに答える" })
  ).toHaveCount(0);
  // 閉じているインタビューのページは、ページはあるが受け付けていないと出す。
  await page.goto(`${CLOSED_BILL_PAGE}/interview`);
  await expect(
    page.getByRole("heading", { name: "いまは受け付けていません" })
  ).toBeVisible();

  await signInAsAdmin(page);
  await page.goto("/admin/interviews");
  await page.getByRole("link", { name: /第915号/ }).click();
  await waitForHydration(page);
  await page.getByRole("button", { name: "開く", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "開く", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "AI インタビューを開きました。"
  );

  const response = await page.goto(CLOSED_BILL_PAGE);
  expect(await response?.headerValue("set-cookie")).toBeNull();
  const entrance = page.getByRole("link", { name: "インタビューに答える" });
  await expect(entrance).toBeVisible();
  await entrance.click();
  await expect(page).toHaveURL(new RegExp(`${CLOSED_BILL_PAGE}/interview$`));
  await expect(
    page.getByRole("button", { name: "同意して始める" })
  ).toBeVisible();
});

test("インタビューの API は、ほかのサイトから・フォームの送り方のものを断り、Cookie を発行しない", async ({
  request,
  baseURL,
}) => {
  for (const path of [
    "/api/interview/next",
    "/api/interview/summary",
    "/api/interview/submit",
  ]) {
    const crossSite = await request.post(path, {
      data: { pagePath: BILL_PAGE },
      headers: { Origin: "https://evil.example" },
    });
    expect(crossSite.status()).toBe(403);
    expect(crossSite.headers()["set-cookie"]).toBeUndefined();

    const formPost = await request.post(path, {
      form: { pagePath: BILL_PAGE, answer: "API のテスト" },
      headers: { Origin: baseURL ?? "" },
    });
    expect(formPost.status()).toBe(415);
    expect(formPost.headers()["set-cookie"]).toBeUndefined();
  }
});

test("ログインしていないと、インタビューの管理画面と柱の案の API は使えない", async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto("/admin/interviews");
  await expect(page).toHaveURL(/\/admin\/login$/);
  const api = await request.post("/api/admin/interviews/1/pillar-suggestions", {
    data: { goal: "目的" },
    headers: { Origin: baseURL ?? "" },
  });
  expect(api.status()).toBe(401);
});

test.describe("画面の JavaScript が動かないとき", () => {
  test.use({ javaScriptEnabled: false });

  test("同意の欄と始めるボタンは押せず、そう知らせる", async ({ page }) => {
    await page.goto(INTERVIEW_PAGE);
    await expect(
      page.getByRole("button", { name: "同意して始める" })
    ).toBeDisabled();
    await expect(
      page.getByRole("checkbox", { name: "上のことを読み、同意します" })
    ).toBeDisabled();
    await expect(
      page.getByText(
        "インタビューは、画面の JavaScript が動いてから始められます。"
      )
    ).toBeVisible();
  });
});
