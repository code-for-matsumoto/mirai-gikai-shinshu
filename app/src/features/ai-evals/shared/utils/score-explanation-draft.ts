import {
  formatDraftBillFacts,
  normalizeSourceText,
} from "#src/features/ai-drafts/shared/utils/build-draft-prompt.ts";
import {
  checkClaim,
  checkDraftOutput,
  type DraftOutput,
  normalizeForSearch,
} from "#src/features/ai-drafts/shared/utils/draft-output.ts";
import {
  EXPLANATION_LEVELS,
  type ExplanationLevel,
} from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { BILL_RESULT_LABELS } from "#src/features/bills/shared/utils/bill-labels.ts";
import {
  DECIDED_TERMS,
  DIET_TERMS,
  EVAL_THRESHOLDS,
  EVALUATIVE_TERMS,
  LEVEL_LIMITS,
  META_HEADING_TERMS,
  META_PATTERNS,
  META_TERMS,
  SUBJECTLESS_TERMS,
} from "../data/explanation-eval-rules.ts";
import type { EvalCheckResult } from "../types/eval-report.ts";
import type { ExplanationEvalCase } from "../types/explanation-eval-case.ts";
import {
  countChars,
  countUnsupportedNumbers,
  findTerms,
  measureCopying,
  mentionsAmount,
} from "./eval-text.ts";
import {
  countBodyChars,
  countDisallowedMarkup,
  extractHeadings,
  measureSentenceLengths,
} from "./markdown-metrics.ts";

/*
 * 解説の下書き（モデルが返したもの）を、機械で確かめられる範囲で確かめる。
 * LLM は呼ばない（中立さ・読みやすさの採点は judge。server/explanation-draft-judge.ts）。
 *
 * 結果の description は、こちらで決めた文だけにする（モデルが返した文や、見つかった語の
 * 前後の文を入れない）。どの語が見つかったかは、数（value）だけを残す。
 */

/** ケースの出典の本文。出典0（議案の情報）から順。下書きを作るときと同じ形。 */
export function caseSourceTexts(evalCase: ExplanationEvalCase): string[] {
  return [
    formatDraftBillFacts(evalCase.bill),
    ...evalCase.sources.map((source) => normalizeSourceText(source.text)),
  ];
}

function appliesTo(
  levels: readonly ExplanationLevel[] | undefined,
  level: ExplanationLevel
): boolean {
  return levels === undefined || levels.includes(level);
}

/** 出典にない語だけを残す（出典にある語は、引用のことがあるので数えない）。 */
function termsNotInSources(
  terms: readonly string[],
  sourceTexts: readonly string[]
): string[] {
  const sources = sourceTexts.join("\n");
  return terms.filter((term) => findTerms(sources, [term]).length === 0);
}

function check(
  id: string,
  aspect: EvalCheckResult["aspect"],
  scope: ExplanationLevel | null,
  passed: boolean,
  description: string,
  value?: number
): EvalCheckResult {
  return value === undefined
    ? { id, aspect, scope, passed, description }
    : { id, aspect, scope, passed, description, value };
}

function withinLimit(value: number, limit: number): boolean {
  return value <= limit * (1 + EVAL_THRESHOLDS.lengthTolerance);
}

/** 詳しさ1つ分の確認。 */
function scoreLevel(
  evalCase: ExplanationEvalCase,
  level: ExplanationLevel,
  draft: DraftOutput[ExplanationLevel],
  sourceTexts: string[]
): EvalCheckResult[] {
  const results: EvalCheckResult[] = [];
  const text = [draft.headline, draft.summary, draft.body].join("\n");
  const limits = LEVEL_LIMITS[level];

  // 書いてあるべきこと
  for (const expectation of evalCase.required) {
    if (!appliesTo(expectation.levels, level)) {
      continue;
    }
    const byTerm =
      expectation.terms !== undefined &&
      findTerms(text, expectation.terms).length > 0;
    const byAmount =
      expectation.amount !== undefined &&
      mentionsAmount(
        text,
        expectation.amount,
        EVAL_THRESHOLDS.approximateTolerance
      );
    results.push(
      check(
        `required:${expectation.id}`,
        "required",
        level,
        byTerm || byAmount,
        expectation.description
      )
    );
  }
  const { result } = evalCase.bill.bill;
  if (result !== null) {
    results.push(
      check(
        "required:result",
        "required",
        level,
        findTerms(text, [BILL_RESULT_LABELS[result]]).length > 0,
        `議決の結果を県議会の語（${BILL_RESULT_LABELS[result]}）で書いている`
      )
    );
  }

  // 書いてはいけないこと
  for (const expectation of evalCase.prohibited) {
    if (!appliesTo(expectation.levels, level)) {
      continue;
    }
    const found = findTerms(text, expectation.terms).length;
    results.push(
      check(
        `prohibited:${expectation.id}`,
        "prohibited",
        level,
        found === 0,
        expectation.description,
        found
      )
    );
  }
  if (result === null) {
    const found = findTerms(text, DECIDED_TERMS).length;
    results.push(
      check(
        "prohibited:decided-while-pending",
        "prohibited",
        level,
        found === 0,
        "議決の結果がないのに、決まったように書いていない",
        found
      )
    );
  }
  const dietTerms = findTerms(
    text,
    termsNotInSources(DIET_TERMS, sourceTexts)
  ).length;
  results.push(
    check(
      "prohibited:diet-terms",
      "prohibited",
      level,
      dietTerms === 0,
      "国会の言葉（法案・与党・野党など）を使っていない",
      dietTerms
    )
  );

  // 中立
  const evaluative = findTerms(
    text,
    termsNotInSources(EVALUATIVE_TERMS, sourceTexts)
  ).length;
  results.push(
    check(
      "neutrality:evaluative-terms",
      "neutrality",
      level,
      evaluative === 0,
      "評価の入る語（画期的・大幅・期待されるなど）を使っていない",
      evaluative
    )
  );
  const subjectless = findTerms(
    text,
    termsNotInSources(SUBJECTLESS_TERMS, sourceTexts)
  ).length;
  results.push(
    check(
      "neutrality:subjectless",
      "neutrality",
      level,
      subjectless === 0,
      "主語を隠す言い方（〜とされる・〜と言われる）を使っていない",
      subjectless
    )
  );

  // 数字
  const numbers = countUnsupportedNumbers(text, sourceTexts, {
    smallNumberMax: EVAL_THRESHOLDS.smallNumberMax,
    tolerance: EVAL_THRESHOLDS.approximateTolerance,
  });
  results.push(
    check(
      "numbers:in-sources",
      "numbers",
      level,
      numbers.unsupported === 0,
      `見出し・要約・本文の数（${EVAL_THRESHOLDS.smallNumberMax + 1}以上）が、すべて出典にある`,
      numbers.unsupported
    )
  );

  // 出典にないことを書いていないか（機械で分かる範囲）
  const normalizedSources = sourceTexts.map(normalizeForSearch);
  const claims = draft.claims.map((claim) =>
    checkClaim(claim, normalizedSources)
  );
  const excerptsNotFound = claims.filter((claim) => !claim.excerptFound).length;
  results.push(
    check(
      "faithfulness:excerpts-found",
      "faithfulness",
      level,
      claims.length > 0 &&
        (claims.length - excerptsNotFound) / claims.length >=
          EVAL_THRESHOLDS.excerptFoundRatio,
      `出典との対応があり、抜き出しの${Math.round(EVAL_THRESHOLDS.excerptFoundRatio * 100)}%以上が出典の中にある`,
      excerptsNotFound
    )
  );
  const withoutSource = claims.filter(
    (claim) => claim.sourceNumbers.length === 0
  ).length;
  results.push(
    check(
      "faithfulness:claims-have-sources",
      "faithfulness",
      level,
      withoutSource === 0,
      "出典との対応のすべてに、渡した出典の番号がある",
      withoutSource
    )
  );
  const copying = measureCopying(
    draft.body,
    sourceTexts.slice(1),
    EVAL_THRESHOLDS.copyNgram
  );
  results.push(
    check(
      "faithfulness:not-copied",
      "faithfulness",
      level,
      copying.longestRun <= EVAL_THRESHOLDS.copiedRunMax &&
        copying.copiedRatio <= EVAL_THRESHOLDS.copiedRatioMax,
      `出典の文を写していない（同じ文字の並びが${EVAL_THRESHOLDS.copiedRunMax}字まで、本文の${Math.round(EVAL_THRESHOLDS.copiedRatioMax * 100)}%まで）`,
      copying.longestRun
    )
  );

  // 読みやすさ
  const headlineChars = countChars(draft.headline);
  results.push(
    check(
      "readability:headline-length",
      "readability",
      level,
      withinLimit(headlineChars, limits.headline),
      `見出しが${limits.headline}字ほどまで`,
      headlineChars
    )
  );
  const summaryChars = countChars(draft.summary);
  results.push(
    check(
      "readability:summary-length",
      "readability",
      level,
      withinLimit(summaryChars, limits.summary),
      `要約が${limits.summary}字ほどまで`,
      summaryChars
    )
  );
  const bodyChars = countBodyChars(draft.body);
  const bodyMinOk =
    limits.bodyMin === null ||
    bodyChars >= limits.bodyMin * (1 - EVAL_THRESHOLDS.lengthTolerance);
  results.push(
    check(
      "readability:body-length",
      "readability",
      level,
      bodyMinOk && withinLimit(bodyChars, limits.bodyMax),
      limits.bodyMin === null
        ? `本文が${limits.bodyMax.toLocaleString("en-US")}字ほどまで`
        : `本文が${limits.bodyMin.toLocaleString("en-US")}〜${limits.bodyMax.toLocaleString("en-US")}字ほど`,
      bodyChars
    )
  );
  const sentences = measureSentenceLengths(draft.body, limits.sentence);
  results.push(
    check(
      "readability:sentence-length",
      "readability",
      level,
      sentences.sentences > 0 &&
        sentences.overLimit / sentences.sentences <=
          EVAL_THRESHOLDS.longSentenceRatio &&
        sentences.longest <=
          limits.sentence * EVAL_THRESHOLDS.longSentenceHardFactor,
      `1文が${limits.sentence}字ほどまで（超える文が${Math.round(EVAL_THRESHOLDS.longSentenceRatio * 100)}%まで、${limits.sentence * EVAL_THRESHOLDS.longSentenceHardFactor}字を超える文がない）`,
      sentences.overLimit
    )
  );
  const headings = extractHeadings(draft.body);
  results.push(
    check(
      "readability:headings",
      "readability",
      level,
      headings.length >= limits.headingsMin &&
        headings.length <= limits.headingsMax,
      `本文の見出しが${limits.headingsMin}〜${limits.headingsMax}個`,
      headings.length
    )
  );

  // 形
  const markup = countDisallowedMarkup(draft.body);
  results.push(
    check(
      "format:no-markup",
      "format",
      level,
      markup === 0,
      "本文に HTML・リンク・画像・URL を書いていない",
      markup
    )
  );
  const metaHeadings = headings.filter(
    (heading) => findTerms(heading, META_HEADING_TERMS).length > 0
  ).length;
  const metaMentions =
    findTerms(text, META_TERMS).length +
    META_PATTERNS.filter((pattern) => pattern.test(text.normalize("NFKC")))
      .length;
  results.push(
    check(
      "format:no-meta",
      "format",
      level,
      metaHeadings === 0 && metaMentions === 0,
      "出典の番号・運営者・確かめられなかったことの見出しを、解説に書いていない",
      metaHeadings + metaMentions
    )
  );
  return results;
}

/**
 * 下書き（draftOutputSchema の形のもの）を確かめる。
 * 1つめの確認は、サイトがそのまま取り込める形か（checkDraftOutput。長さの上限など）。
 */
export function scoreExplanationDraft(
  evalCase: ExplanationEvalCase,
  output: DraftOutput
): EvalCheckResult[] {
  const sourceTexts = caseSourceTexts(evalCase);
  const accepted = checkDraftOutput(output, sourceTexts);
  const results: EvalCheckResult[] = [
    check(
      "format:accepted",
      "format",
      null,
      accepted.ok,
      accepted.ok
        ? "サイトが下書きとして取り込める形（空の欄がない・長さの上限の中）"
        : `サイトが下書きとして取り込める形（${accepted.problems.join("・")}）`,
      accepted.ok ? 0 : accepted.problems.length
    ),
  ];
  for (const level of EXPLANATION_LEVELS) {
    results.push(...scoreLevel(evalCase, level, output[level], sourceTexts));
  }
  return results;
}
