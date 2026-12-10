import type { BillKind } from "#src/features/bills/shared/types/bill-values.ts";

/**
 * 件名から議案の種類を判断する規則。上から順に見て、最初に当てはまったものにする。
 * 件名の終わり方で決めるものを先に置く（「〜予算の確保を求める意見書（案）」を
 * 予算にしないため）。
 */
const RULES: { kind: BillKind; pattern: RegExp }[] = [
  { kind: "report", pattern: /報告$/ },
  { kind: "opinion", pattern: /意見書(（案）)?$/ },
  { kind: "resolution", pattern: /決議(（案）)?$/ },
  { kind: "rule", pattern: /規則(案|（案）)$/ },
  { kind: "ordinance", pattern: /条例(案|（案）)$/ },
  { kind: "accounts", pattern: /決算の認定について$/ },
  { kind: "budget", pattern: /予算(（第[0-9]+号）)?案$/ },
  {
    kind: "personnel",
    pattern: /の(選任|任命|推薦)について$|候補者の推薦について$/,
  },
  {
    kind: "case",
    pattern:
      /(契約の締結|指定管理者の指定|和解|損害賠償|権利の放棄|購入|取得|処分|負担|発売額|変更)について$/,
  },
];

/** 半角の括弧と数字を全角・半角にそろえ、空白を除く。 */
function normalizeTitle(title: string): string {
  return title
    .replace(/[\s　]/g, "")
    .replace(/\(/g, "（")
    .replace(/\)/g, "）")
    .replace(/[０-９]/g, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0)
    );
}

/**
 * 件名から議案の種類（予算・条例・事件・人事・決算・意見書・決議・規則・報告）を判断する。
 * 当てはまる規則がなければ「不明」にする（無理に当てない）。
 * 「その他」は、管理者が手で付けるためのもので、ここでは返さない。
 */
export function classifyBillKind(title: string): BillKind {
  const normalized = normalizeTitle(title);
  return (
    RULES.find(({ pattern }) => pattern.test(normalized))?.kind ?? "unknown"
  );
}
