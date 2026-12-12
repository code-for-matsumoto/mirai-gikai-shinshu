import { INTERVIEW_REPORT_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";
import { E2E_REPORT_COPIED_ANSWER } from "./support/interview-report-sample.ts";

// AI インタビューのレポート（#89）。LLM は呼ばない。
// e2e/support/seed.ts が、第916号に「含める」とした架空の回答5件と、AI が作った体の
// 書きかけのレポート（全体のまとめが回答の文を写している）を入れてある。
// 管理者が写しの印を見て直し、確かめる項目にチェックして公開すると、公開ページに出る。
// 第917号は、「含める」とした回答が4件で、公開できない（公開できるのは5件から）。

const BILL_PAGE = "/sessions/2020-08-extraordinary/bills/governor-916";
const REPORT_PAGE = `${BILL_PAGE}/interview/report`;
const FIXED_OVERVIEW =
  "通しのテストのレポートで、窓口や手続きを使いやすくしてほしいという声をまとめた。";

test.describe("公開する前と非公開に戻したあとは 404", () => {
  // 公開する前と非公開に戻したあとに、レポートのページが 404 になることを確かめる。
  test.use({ allowedConsoleErrors: [/404/] });

  test("レポートの写しの印を直し、確かめる項目にチェックして公開すると、公開ページに出る", async ({
    page,
  }) => {
    // 公開する前は、レポートのページは 404 で、議案のページにリンクもない。
    const before = await page.goto(REPORT_PAGE);
    expect(before?.status()).toBe(404);
    await page.goto(BILL_PAGE);
    await expect(
      page.getByRole("link", { name: "レポートを読む" })
    ).toHaveCount(0);

    await signInAsAdmin(page);
    await page.goto("/admin/interviews");
    await page.getByRole("link", { name: /第916号/ }).click();
    await page.getByRole("link", { name: "レポートの画面を開く" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "AI インタビューのレポート"
    );
    await waitForHydration(page);

    // 材料の数は、回答の記録から数えたもの（含める 5件）。
    await expect(
      page.getByRole("region", { name: "材料にした回答" })
    ).toContainText("5件");

    // 全体のまとめに、写しの疑いの印が付き、公開の操作は出ない。
    await expect(
      page.getByText(
        /回答の文を写している疑いのある欄: 全体のまとめ（\d+文字）/
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "レポートを公開する" })
    ).toHaveCount(0);
    await checkAccessibility(page);

    // 言い換えて保存すると、印が消え、確かめる項目が出る。
    await page
      .getByRole("textbox", { name: "全体のまとめ" })
      .fill(FIXED_OVERVIEW);
    await page.getByRole("button", { name: /レポートを保存する/ }).click();
    await expect(page.getByRole("status")).toContainText(
      "レポートを保存しました。"
    );
    await expect(page.getByText(/写している疑いのある欄/)).toHaveCount(0);

    const checklist = page.getByRole("group", {
      name: "公開の前に確かめる項目",
    });
    await expect(checklist.getByRole("checkbox")).toHaveCount(
      INTERVIEW_REPORT_PUBLISH_CHECKLIST.length
    );
    const publish = page.getByRole("button", { name: "レポートを公開する" });
    for (const item of INTERVIEW_REPORT_PUBLISH_CHECKLIST) {
      await expect(publish).toBeDisabled();
      await checklist
        .getByRole("checkbox", { name: new RegExp(`^${item.number}\\. `) })
        .check();
    }
    await publish.click();
    await expect(page.getByRole("status")).toContainText(
      "レポートを公開しました。"
    );

    // 操作の記録には、どの議案のレポートかだけが残り、レポートと回答の本文は残らない。
    await page.goto("/admin/audit-logs");
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "第916号" })
        .filter({ hasText: "レポートを公開" })
    ).toHaveCount(1);
    await expect(page.getByText(FIXED_OVERVIEW)).toHaveCount(0);
    await expect(page.getByText(E2E_REPORT_COPIED_ANSWER)).toHaveCount(0);

    // 公開ページ: 件数・期間・立場ごとの件数・まとめと、決まった注意の文。回答の文は出ない。
    const response = await page.goto(REPORT_PAGE);
    expect(response?.status()).toBe(200);
    expect(await response?.headerValue("set-cookie")).toBeNull();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "AI インタビューのレポート：通しのテスト用の条例案（インタビューのレポート）"
    );
    await expect(page.getByText(FIXED_OVERVIEW)).toBeVisible();
    await expect(
      page.getByText(/統計的な調査（世論調査）ではなく/)
    ).toBeVisible();
    await expect(page.getByText(/1人ずつの回答は公開しません/)).toBeVisible();
    await expect(
      page.getByText("もとにした回答", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("5件", { exact: true })).toBeVisible();
    await expect(
      page.getByText("令和2年8月18日〜令和2年8月19日")
    ).toBeVisible();
    await expect(page.getByText(E2E_REPORT_COPIED_ANSWER)).toHaveCount(0);
    await expect(
      page.getByText("通しのテストの回答で、手続きを短くしてほしいです。")
    ).toHaveCount(0);

    // 議案のページから、レポートへ辿れる。
    await page.goto(BILL_PAGE);
    await page.getByRole("link", { name: "レポートを読む" }).click();
    await expect(page).toHaveURL(new RegExp(`${REPORT_PAGE}$`));

    // 非公開に戻すと、レポートのページは 404 になる。
    await page.goto("/admin/interviews");
    await page.getByRole("link", { name: /第916号/ }).click();
    await page.getByRole("link", { name: "レポートの画面を開く" }).click();
    await waitForHydration(page);
    await page.getByRole("button", { name: "非公開（下書き）に戻す" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "非公開にする" })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "レポートを非公開（下書き）にしました。"
    );
    const after = await page.goto(REPORT_PAGE);
    expect(after?.status()).toBe(404);
  });
});

test.describe("回答が5件より少ないレポート", () => {
  // 公開できないレポートのページが 404 になることを確かめる。
  test.use({ allowedConsoleErrors: [/404/] });

  test("公開の操作を出さずに理由を出し、作る前の欄でも公開できないことを知らせる", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await page.goto("/admin/interviews");
    await page.getByRole("link", { name: /第917号/ }).click();
    await page.getByRole("link", { name: "レポートの画面を開く" }).click();
    await waitForHydration(page);

    await expect(
      page.getByText(
        /「含める」とした回答が5件より少ないので、作れても公開はできません/
      )
    ).toBeVisible();
    await expect(
      page.getByText(/もとにした回答が4件で、公開できません/)
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: "公開の前に確かめる項目" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "レポートを公開する" })
    ).toHaveCount(0);
    await checkAccessibility(page);

    const response = await page.goto(
      "/sessions/2020-08-extraordinary/bills/governor-917/interview/report"
    );
    expect(response?.status()).toBe(404);
  });
});

test("ログインしていないと、レポートの管理画面は使えない", async ({ page }) => {
  await page.goto("/admin/interviews/1/report");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
