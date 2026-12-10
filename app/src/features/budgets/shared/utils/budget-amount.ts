/**
 * 予算の金額（千円の単位の整数）を、読みやすい文にする純粋関数。
 * 浮動小数の誤差を持ち込まないよう、まるめは整数の割り算と Math.round だけで行う。
 *
 * まるめ方（formatBudgetAmount）
 * - 1兆円以上: 億円のけたでまるめ、「1兆659億円」
 * - 100億円以上: 億円のけたでまるめ、「2,369億円」
 * - 1億円以上: 0.1億円のけたでまるめ、「14.7億円」（「15.0」は「15」）
 * - 1万円以上: 万円のけたでまるめ、「1,966万円」
 * - それより小さい: 千円のまま、「1千円」
 * まるめた結果がけたを繰り上がるとき（9999.6万円 → 1億円）は、上のけたの書き方にする。
 */

const THOUSAND_PER_MAN = 10; // 1万円 = 10千円
const THOUSAND_PER_OKU = 100_000; // 1億円 = 100,000千円
const THOUSAND_PER_TENTH_OKU = 10_000; // 0.1億円 = 10,000千円
const OKU_PER_CHO = 10_000; // 1兆円 = 1万億円

function assertAmount(thousandYen: number): void {
  if (!Number.isSafeInteger(thousandYen) || thousandYen < 0) {
    throw new RangeError("金額は0以上の整数（千円）で渡す");
  }
}

/** 整数を、3けたごとのカンマつきにする（1065851898 → 1,065,851,898）。 */
export function withCommas(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 0.1 の単位の整数を、小数1けたの文にする（147 → 14.7、150 → 15）。 */
function formatTenths(tenths: number): string {
  const whole = Math.floor(tenths / 10);
  const decimal = tenths % 10;
  return decimal === 0 ? withCommas(whole) : `${withCommas(whole)}.${decimal}`;
}

/** 金額（千円）を、まるめた読みやすい文にする（1,065,851,898 → 「1兆659億円」）。 */
export function formatBudgetAmount(thousandYen: number): string {
  assertAmount(thousandYen);
  if (thousandYen === 0) {
    return "0円";
  }
  if (thousandYen < THOUSAND_PER_MAN) {
    return `${thousandYen}千円`;
  }
  if (thousandYen < THOUSAND_PER_OKU) {
    const man = Math.round(thousandYen / THOUSAND_PER_MAN);
    if (man < 10_000) {
      return `${withCommas(man)}万円`;
    }
  }
  const tenthsOfOku = Math.round(thousandYen / THOUSAND_PER_TENTH_OKU);
  if (tenthsOfOku < 1_000) {
    return `${formatTenths(tenthsOfOku)}億円`;
  }
  const oku = Math.round(thousandYen / THOUSAND_PER_OKU);
  if (oku < OKU_PER_CHO) {
    return `${withCommas(oku)}億円`;
  }
  const cho = Math.floor(oku / OKU_PER_CHO);
  const restOku = oku % OKU_PER_CHO;
  return restOku === 0 ? `${cho}兆円` : `${cho}兆${restOku}億円`;
}

/**
 * 金額（千円）を、まるめない文にする（1,065,851,898 → 「1兆658億5189万8千円」）。
 * 県の資料（当初予算案のポイント）と同じ書き方。
 */
export function formatExactAmount(thousandYen: number): string {
  assertAmount(thousandYen);
  if (thousandYen === 0) {
    return "0円";
  }
  const cho = Math.floor(thousandYen / (THOUSAND_PER_OKU * OKU_PER_CHO));
  const oku = Math.floor(thousandYen / THOUSAND_PER_OKU) % OKU_PER_CHO;
  const man = Math.floor(thousandYen / THOUSAND_PER_MAN) % 10_000;
  const sen = thousandYen % THOUSAND_PER_MAN;
  const parts = [
    cho > 0 ? `${cho}兆` : "",
    oku > 0 ? `${oku}億` : "",
    man > 0 ? `${man}万` : "",
    sen > 0 ? `${sen}千` : "",
  ].join("");
  return `${parts}円`;
}

/** 金額（千円）を、県の資料の表と同じ「1,065,851,898千円」の形にする。 */
export function formatThousandYen(thousandYen: number): string {
  assertAmount(thousandYen);
  return `${withCommas(thousandYen)}千円`;
}

export type BudgetChange = {
  direction: "up" | "down" | "same";
  /** 「540億円増」「12億円減」「増減なし」 */
  amountLabel: string;
  /** 「5.3%増」「16.4%減」。前の年度が0円なら null（割合を出せない）。 */
  rateLabel: string | null;
};

/**
 * 前の年度からの増減。前の年度の金額がなければ null。
 * 割合は、前の年度の金額に対する増減を、小数1けたでまるめる。
 */
export function describeBudgetChange(
  current: number,
  previous: number | null
): BudgetChange | null {
  assertAmount(current);
  if (previous === null) {
    return null;
  }
  assertAmount(previous);
  const diff = current - previous;
  if (diff === 0) {
    return { direction: "same", amountLabel: "増減なし", rateLabel: "0.0%" };
  }
  const direction = diff > 0 ? "up" : "down";
  const word = diff > 0 ? "増" : "減";
  const amountLabel = `${formatBudgetAmount(Math.abs(diff))}${word}`;
  if (previous === 0) {
    return { direction, amountLabel, rateLabel: null };
  }
  const tenths = Math.round((Math.abs(diff) * 1_000) / previous);
  const rate = `${Math.floor(tenths / 10)}.${tenths % 10}`;
  return { direction, amountLabel, rateLabel: `${rate}%${word}` };
}

/** 増減を1つの文にする（「540億円増（5.3%増）」）。比べられなければ null。 */
export function formatBudgetChange(change: BudgetChange | null): string | null {
  if (!change) {
    return null;
  }
  if (change.direction === "same" || change.rateLabel === null) {
    return change.amountLabel;
  }
  return `${change.amountLabel}（${change.rateLabel}）`;
}

/**
 * 全体に占める割合を、小数1けたの文にする（「22.2%」）。全体が0か空なら null。
 */
export function formatShare(
  amount: number,
  total: number | null
): string | null {
  assertAmount(amount);
  if (total === null || total <= 0) {
    return null;
  }
  const tenths = Math.round((amount * 1_000) / total);
  return `${Math.floor(tenths / 10)}.${tenths % 10}%`;
}

/**
 * 横棒グラフの棒の長さ（いちばん多いものを100とした割合。小数1けた）。
 * 0円でなければ、短すぎて見えなくならないよう 0.5 より短くしない。
 */
export function barWidthPercent(amount: number, max: number): number {
  assertAmount(amount);
  if (max <= 0 || amount === 0) {
    return 0;
  }
  const tenths = Math.round((amount * 1_000) / max);
  return Math.max(tenths / 10, 0.5);
}
