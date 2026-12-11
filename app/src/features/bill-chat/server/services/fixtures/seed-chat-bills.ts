import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  findExplanationForAdmin,
  publishExplanation,
  saveExplanationDraft,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import {
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import type { Database } from "#src/lib/database.ts";

/*
 * AI チャットのテスト用の、架空の会期と議案（テストの中で作る D1 に入れる）。
 * - 第1号: 公開。解説（ふつう）を公開したあと、書きかけの版を直してある
 * - 第2号: 公開。解説なし
 * - 第3号: 下書き。解説（ふつう）は公開してある（議案が下書きなので出さない）
 * - 第4号: 公開。解説は下書きだけ
 */

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const ACTOR = { id: "test-admin", name: "テストの管理者" };

export const CHAT_TEST_PAGES = {
  withExplanation: "/sessions/2026-11-regular/bills/governor-1",
  noExplanation: "/sessions/2026-11-regular/bills/governor-2",
  draftBill: "/sessions/2026-11-regular/bills/governor-3",
  draftExplanation: "/sessions/2026-11-regular/bills/governor-4",
} as const;

/** 公開した版の目印。書きかけの版の目印は材料に入らないことを確かめる。 */
export const PUBLISHED_MARKER = "公開した版の本文（見本の手数料を300円にする）";
export const DRAFT_MARKER = "書きかけの版の本文（まだ公開していない）";

async function writeExplanation(
  db: Database,
  billId: number,
  level: ExplanationLevel,
  body: string,
  publish: boolean
) {
  await saveExplanationDraft(db, billId, level, {
    headline: "見本の手数料が変わります",
    summary: "見本の手数料を変える条例案です。",
    body,
    origin: "human",
    sources: [
      {
        title: "見本の議案説明要旨",
        publisher: "見本県",
        url: "https://example.com/chat-test/summary.pdf",
        pageUrl: null,
        checkedOn: "2026-12-01",
      },
    ],
  });
  if (publish) {
    const row = await findExplanationForAdmin(db, billId, level);
    await publishExplanation(db, {
      billId,
      level,
      checkedRevision: row?.revision ?? 0,
      actor: ACTOR,
    });
  }
}

export async function seedChatBills(db: Database) {
  const session = await createAssemblySession(db, {
    kind: "regular",
    year: 2026,
    month: 11,
    sourceUrl: SOURCE,
  });
  const bills = [];
  for (const number of [1, 2, 3, 4]) {
    const bill = await createBill(db, {
      sessionId: session.id,
      numberSeries: "governor",
      number,
      title: `見本の手数料条例の一部を改正する条例案（${number}）`,
      kind: "ordinance",
      submitter: "governor",
      sourceUrl: `${SOURCE}#bill-${number}`,
    });
    bills.push(bill);
  }
  const [withExplanation, noExplanation, draftBill, draftExplanation] = bills;
  for (const bill of [withExplanation, noExplanation, draftExplanation]) {
    await updateBillPublishStatus(db, bill.id, "published");
  }
  await writeExplanation(
    db,
    withExplanation.id,
    "standard",
    PUBLISHED_MARKER,
    true
  );
  // 公開したあとに書きかけの版を直す（公開した版は変わらない）。
  await writeExplanation(
    db,
    withExplanation.id,
    "standard",
    DRAFT_MARKER,
    false
  );
  await writeExplanation(db, draftBill.id, "standard", PUBLISHED_MARKER, true);
  await writeExplanation(
    db,
    draftExplanation.id,
    "standard",
    DRAFT_MARKER,
    false
  );
  return { withExplanationId: withExplanation.id };
}
