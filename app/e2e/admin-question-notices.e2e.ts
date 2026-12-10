import { signInAsAdmin } from "./support/admin.ts";
import { expect, test } from "./support/fixtures.ts";
import { checkAccessibility, waitForHydration } from "./support/page-checks.ts";

// 管理画面で発言通告の確認待ちの発言者を議員に結びつけ、公開し、公開ページに出るまでの流れ。
// 公開は、発言通告を公開するときに確かめる項目（1・5・6）のすべてにチェックし、
// 確認待ちの発言者がいないときだけできる（docs/shinshu/publish-checklist.md）。
// 使う会期（令和2年8月臨時会）と下書きの版は e2e/support/seed.ts が入れる。
// 「架空 治郎」は、架空の名簿の「架空 次郎」と表記が違うので、確認待ちになっている。

/** 確かめる項目（1・5・6）の文。チェックボックスの名前に入っている。 */
const QUESTION_NOTICE_CHECKLIST = [
  /議案の番号・件名・会期・結果が、県議会のページと合っている/,
  /出典のリンクを開いて、目当ての資料が出ることを確かめた/,
  /請願者などの私人の名前・住所・連絡先が入っていない/,
];

const SESSION_PATH = "/sessions/2020-08-extraordinary";
const TOPIC = "通しのテスト用の項目：用水路の改修について";

test("確認待ちの発言者を議員に結びつけ、確かめる項目にチェックして公開すると、公開ページと議員のページに出る", async ({
  page,
}) => {
  // 公開する前は、発言通告のページは 404。
  const before = await page.request.get(`${SESSION_PATH}/questions`);
  expect(before.status()).toBe(404);

  await signInAsAdmin(page);
  await page.goto("/admin/question-notices");
  await page.getByRole("link", { name: "令和2年8月臨時会" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "発言通告（令和2年8月臨時会）"
  );
  await waitForHydration(page);
  await checkAccessibility(page);

  // 確認待ちが残っている間は、公開できない。
  await expect(
    page.getByRole("button", { name: "この版を公開する" })
  ).toBeDisabled();
  await expect(page.getByText(/確認待ちの発言者が1\s*人います/)).toBeVisible();

  // 名簿の氏名と一致しなかった発言者。候補（ふりがなが同じ議員）が先に選ばれている。
  const speaker = page
    .getByRole("listitem")
    .filter({ has: page.getByText("架空 治郎", { exact: true }) })
    .filter({ hasText: "確認待ち" });
  await expect(speaker.getByLabel("名簿の議員")).toHaveValue(/.+/);
  await expect(speaker.getByRole("option", { selected: true })).toHaveText(
    /架空 次郎/
  );
  await speaker.getByRole("button", { name: "この議員に結びつける" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /発言者の結びつけを保存しました。/
  );
  await expect(page.getByText("管理者が議員を選んだ: 架空 次郎")).toBeVisible();

  // 結びつけたあとは、確かめる項目のすべてにチェックすると公開できる。
  await waitForHydration(page);
  const publish = page.getByRole("button", { name: "この版を公開する" });
  for (const name of QUESTION_NOTICE_CHECKLIST) {
    await expect(publish).toBeDisabled();
    await page.getByRole("checkbox", { name }).check();
  }
  await publish.click();
  await expect(page.getByRole("status")).toHaveText(/発言通告を公開しました。/);

  // 操作の記録に、どの会期の発言通告を公開したかが残る。
  await page.goto("/admin/audit-logs");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: "令和2年8月臨時会の発言通告" })
      .filter({ hasText: "発言通告の版を公開" })
  ).toHaveCount(1);

  // 会期のページ → 発言通告のページ → 議員のページ、と辿れる。
  await page.goto(SESSION_PATH);
  await page
    .getByRole("link", { name: "令和2年8月臨時会の発言通告を見る" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "令和2年8月臨時会の発言通告"
  );
  await expect(page.getByText(TOPIC)).toBeVisible();
  await page.getByRole("link", { name: "架空 治郎" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("架空 次郎");
  const section = page.getByRole("region", {
    name: "本会議での質問（発言通告）",
  });
  await expect(section.getByText(TOPIC)).toBeVisible();
  await expect(
    section.getByRole("link", { name: "令和2年8月臨時会" })
  ).toBeVisible();
});
