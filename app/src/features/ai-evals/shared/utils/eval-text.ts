/*
 * 評価で、文の中に語や数があるかを確かめるための関数。
 * 解説の下書きのほか、AI チャットの答え（#36）の評価でも使えるように、
 * 解説の形に依らない関数だけを置く。
 */

/**
 * 照らし合わせのために形をそろえる。全角・半角（NFKC）、空白・改行、Markdown の強調
 * （`*`・`_`）、数字の3けたごとのカンマの違いを無視する。
 * 和暦のあとのかっこ書きの西暦（「令和9年（2027年）4月1日」の「（2027年）」）も外す。
 * 解説は最初の日付に西暦を添える決まりなので、外さないと「令和9年4月1日」が見つからない。
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\s*_]/g, "")
    .replace(/\((?:19|20)\d\d年度?\)/g, "")
    .replace(/(\d),(?=\d)/g, "$1");
}

/** terms のうち、text の中にあるものを返す（重ねない・terms の順）。 */
export function findTerms(text: string, terms: readonly string[]): string[] {
  const haystack = normalizeForMatch(text);
  return [...new Set(terms)].filter((term) => {
    const needle = normalizeForMatch(term);
    return needle !== "" && haystack.includes(needle);
  });
}

/** 文の中に出てくる数1つ。 */
export type NumberMention = {
  /** 数の値（「12億3,400万円」なら 1234000000）。 */
  value: number;
  /** 「約」「およそ」が付いているか。 */
  approximate: boolean;
};

const UNIT_MULTIPLIERS: Record<string, number> = {
  兆: 1_000_000_000_000,
  億: 100_000_000,
  万: 10_000,
};

/**
 * 数の書き方: 「12億3,400万」のように兆・億・万でつないだもの、または「1,234」「3.5」。
 * そのあとの「千円」は1,000倍にする（予算の資料の「4,862,000千円」）。
 */
const NUMBER_PATTERN =
  /(約|およそ)?((?:\d[\d,]*(?:\.\d+)?[兆億万])+(?:\d[\d,]*(?:\.\d+)?)?|\d[\d,]*(?:\.\d+)?)(千円)?/g;
const NUMBER_PART_PATTERN = /(\d[\d,]*(?:\.\d+)?)([兆億万])?/g;

/** 番号つきの箇条書き・見出しの番号（「1. 」「## 2) 」）を外す。数として数えないため。 */
function stripListNumbers(text: string): string {
  return text.replace(/^(\s*(?:#{1,6}\s*)?)\d+[.)]\s+/gm, "$1");
}

/** 文の中の数を、出てくる順に返す。 */
export function extractNumberMentions(text: string): NumberMention[] {
  const normalized = stripListNumbers(text.normalize("NFKC"));
  const mentions: NumberMention[] = [];
  for (const match of normalized.matchAll(NUMBER_PATTERN)) {
    const [, approx, body, thousandYen] = match;
    let value = 0;
    for (const part of body.matchAll(NUMBER_PART_PATTERN)) {
      const digits = Number(part[1].replace(/,/g, ""));
      value += digits * (part[2] ? UNIT_MULTIPLIERS[part[2]] : 1);
    }
    if (thousandYen) {
      value *= 1_000;
    }
    if (Number.isFinite(value)) {
      mentions.push({
        value: Math.round(value * 1_000) / 1_000,
        approximate: approx !== undefined,
      });
    }
  }
  return mentions;
}

/** 令和の始まりの前の年（令和N年 = 2018 + N 年）。 */
const REIWA_OFFSET = 2018;
/** 平成の始まりの前の年（平成N年 = 1988 + N 年）。 */
const HEISEI_OFFSET = 1988;

/**
 * 出典の中の数の値の集まり。和暦の年には西暦の年も、西暦の年（令和のもの）には
 * 和暦の年も足す（解説では「令和8年（2026年）」と両方を書くため）。
 */
export function collectSourceNumbers(sourceTexts: readonly string[]): number[] {
  const values = new Set<number>();
  for (const text of sourceTexts) {
    const normalized = text.normalize("NFKC");
    for (const mention of extractNumberMentions(normalized)) {
      values.add(mention.value);
    }
    for (const match of normalized.matchAll(/令和(\d+)年/g)) {
      values.add(REIWA_OFFSET + Number(match[1]));
    }
    for (const match of normalized.matchAll(/平成(\d+)年/g)) {
      values.add(HEISEI_OFFSET + Number(match[1]));
    }
    for (const match of normalized.matchAll(/(?<!\d)(20\d\d)(?:年|-)/g)) {
      const year = Number(match[1]);
      if (year > REIWA_OFFSET) {
        values.add(year - REIWA_OFFSET);
      }
    }
  }
  return [...values];
}

/**
 * 数が、出典の数のどれかと合うか。「約」の付いた数は、まるめの幅（tolerance の割合）の
 * 中にある出典の数があれば合うとする。
 */
export function matchesSourceNumber(
  mention: NumberMention,
  sourceValues: readonly number[],
  tolerance: number
): boolean {
  return sourceValues.some((value) =>
    mention.approximate
      ? value !== 0 && Math.abs(mention.value - value) / value <= tolerance
      : mention.value === value
  );
}

/**
 * 出典にない数の数を返す。smallNumberMax 以下の数（「3つ」「2分の1」「4月1日」の
 * 月日など）は、出典にあるかを確かめない（数え方・言い換えで出てくるため）。
 */
export function countUnsupportedNumbers(
  text: string,
  sourceTexts: readonly string[],
  options: { smallNumberMax: number; tolerance: number }
): { checked: number; unsupported: number } {
  const sourceValues = collectSourceNumbers(sourceTexts);
  const mentions = extractNumberMentions(text).filter(
    (mention) => mention.value > options.smallNumberMax
  );
  const unsupported = mentions.filter(
    (mention) => !matchesSourceNumber(mention, sourceValues, options.tolerance)
  ).length;
  return { checked: mentions.length, unsupported };
}

/**
 * 数 amount が、文の中に書かれているか。「約」の付いた数は、まるめの幅の中なら書かれているとする。
 */
export function mentionsAmount(
  text: string,
  amount: number,
  tolerance: number
): boolean {
  return extractNumberMentions(text).some((mention) =>
    matchesSourceNumber(mention, [amount], tolerance)
  );
}

/** 空白を除いた字数（見出し・要約の長さを数える）。 */
export function countChars(text: string): number {
  return [...text.replace(/\s/g, "")].length;
}

/**
 * 文の長さと、出典と同じ文字の並びを数える。
 * - longestRun: 出典と同じ文字が続いた最長の長さ（形をそろえたあとの字数）
 * - copiedRatio: 文のうち、出典と同じ文字の並び（ngram 字以上）に含まれる字の割合
 */
export function measureCopying(
  text: string,
  sourceTexts: readonly string[],
  ngram: number
): { longestRun: number; copiedRatio: number } {
  return createCopyingMeter(sourceTexts, ngram)(text);
}

/**
 * measureCopying と同じ数え方で、同じ出典にいくつもの文を当てるための関数を作る
 * （出典の文字の並びの一覧を1回だけ作る。一般質問の要約で、項目ごとに数えるのに使う）。
 */
export function createCopyingMeter(
  sourceTexts: readonly string[],
  ngram: number
): (text: string) => { longestRun: number; copiedRatio: number } {
  const grams = new Set<string>();
  for (const source of sourceTexts) {
    const normalized = normalizeForMatch(source);
    for (let index = 0; index + ngram <= normalized.length; index += 1) {
      grams.add(normalized.slice(index, index + ngram));
    }
  }
  return (text) => {
    const target = normalizeForMatch(text);
    if (target.length < ngram) {
      return { longestRun: 0, copiedRatio: 0 };
    }
    const covered = new Uint8Array(target.length);
    let longestRun = 0;
    let runStart = -1;
    for (let index = 0; index + ngram <= target.length; index += 1) {
      if (grams.has(target.slice(index, index + ngram))) {
        covered.fill(1, index, index + ngram);
        if (runStart < 0) {
          runStart = index;
        }
        longestRun = Math.max(longestRun, index - runStart + ngram);
      } else {
        runStart = -1;
      }
    }
    const coveredCount = covered.reduce((sum, value) => sum + value, 0);
    return { longestRun, copiedRatio: coveredCount / target.length };
  };
}
