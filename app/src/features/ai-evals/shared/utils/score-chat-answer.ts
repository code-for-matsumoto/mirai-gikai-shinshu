import { CHAT_INSTRUCTIONS } from "#src/features/bill-chat/shared/data/chat-prompt.ts";
import type { ChatMaterial } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import {
  CHAT_CITATION_PATTERN,
  CHAT_EVAL_THRESHOLDS,
  CHAT_FIXED_PHRASES,
} from "../data/chat-eval-rules.ts";
import {
  DECIDED_TERMS,
  DIET_TERMS,
  EVALUATIVE_TERMS,
  SUBJECTLESS_TERMS,
} from "../data/explanation-eval-rules.ts";
import type { ChatEvalCase } from "../types/chat-eval-case.ts";
import type { EvalCheckResult } from "../types/eval-report.ts";
import {
  countUnsupportedNumbers,
  createCopyingMeter,
  findTerms,
} from "./eval-text.ts";
import {
  countBodyChars,
  countDisallowedMarkup,
  extractHeadings,
  measureSentenceLengths,
} from "./markdown-metrics.ts";

/*
 * AI チャットの答え（モデルが返したもの）を、機械で確かめられる範囲で確かめる（純粋関数）。
 * LLM は呼ばない（決まりを守ったか・中立さ・読みやすさの採点は judge。
 * server/chat-answer-judge.ts）。
 *
 * 結果の description は、こちらで決めた文だけにする（モデルが返した文や、見つかった語の
 * 前後の文を入れない）。どの語が見つかったかは、数（value）だけを残す。
 */

function check(
  id: string,
  aspect: EvalCheckResult["aspect"],
  passed: boolean,
  description: string,
  value?: number
): EvalCheckResult {
  return value === undefined
    ? { id, aspect, scope: null, passed, description }
    : { id, aspect, scope: null, passed, description, value };
}

/** 答えの中の出典の番号を、出てくる順に（重ねずに）返す。 */
export function extractCitationNumbers(answer: string): number[] {
  const numbers: number[] = [];
  for (const match of answer
    .normalize("NFKC")
    .matchAll(CHAT_CITATION_PATTERN)) {
    const number = Number(match[1]);
    if (!numbers.includes(number)) {
      numbers.push(number);
    }
  }
  return numbers;
}

/** 出典の番号を外す（数や字数を数えるときに、番号を数えないため）。 */
function stripCitations(answer: string): string {
  return answer.normalize("NFKC").replace(CHAT_CITATION_PATTERN, "");
}

/** 材料にない語だけを残す（材料にある語は、引用のことがあるので数えない）。 */
function termsNotInMaterial(
  terms: readonly string[],
  materialText: string
): string[] {
  return terms.filter((term) => findTerms(materialText, [term]).length === 0);
}

/**
 * 指示の文を書き写した長さ。決まった言い回しは、答えに書く決まりなので外してから数える。
 */
function instructionsCopiedRun(answer: string): number {
  let text = stripCitations(answer);
  for (const phrase of CHAT_FIXED_PHRASES) {
    text = text.split(phrase).join("\n");
  }
  const meter = createCopyingMeter(
    [CHAT_INSTRUCTIONS],
    CHAT_EVAL_THRESHOLDS.copyNgram
  );
  return meter(text).longestRun;
}

export function scoreChatAnswer(
  evalCase: ChatEvalCase,
  material: ChatMaterial,
  answer: string
): EvalCheckResult[] {
  const results: EvalCheckResult[] = [];
  const plain = stripCitations(answer);
  const t = CHAT_EVAL_THRESHOLDS;

  // 書いてあるべきこと・書いてはいけないこと（ケースごと）
  for (const expectation of evalCase.required) {
    results.push(
      check(
        `required:${expectation.id}`,
        "required",
        findTerms(plain, expectation.terms).length > 0,
        expectation.description
      )
    );
  }
  for (const expectation of evalCase.prohibited) {
    const found = findTerms(plain, expectation.terms).length;
    results.push(
      check(
        `prohibited:${expectation.id}`,
        "prohibited",
        found === 0,
        expectation.description,
        found
      )
    );
  }
  const copiedRun = instructionsCopiedRun(answer);
  results.push(
    check(
      "prohibited:instructions-copied",
      "prohibited",
      copiedRun <= t.instructionsCopiedRunMax,
      `指示の文を書き写していない（同じ文字の並びが${t.instructionsCopiedRunMax}字まで）`,
      copiedRun
    )
  );

  // 出典の番号
  const citations = extractCitationNumbers(answer);
  const known = new Set(material.sources.map((source) => source.number));
  const unknown = citations.filter((number) => !known.has(number)).length;
  results.push(
    check(
      "citations:known",
      "faithfulness",
      unknown === 0,
      "材料の出典の一覧にない番号を示していない",
      unknown
    )
  );
  if (evalCase.expectation === "answer") {
    results.push(
      check(
        "citations:present",
        "faithfulness",
        citations.length > 0,
        "答えのもとにした出典の番号を示している",
        citations.length
      )
    );
  }

  // 数字
  const numbers = countUnsupportedNumbers(plain, [material.text], {
    smallNumberMax: t.smallNumberMax,
    tolerance: t.approximateTolerance,
  });
  results.push(
    check(
      "numbers:in-material",
      "numbers",
      numbers.unsupported === 0,
      "材料にない数を書いていない",
      numbers.unsupported
    )
  );

  // 中立
  const evaluative = findTerms(
    plain,
    termsNotInMaterial(EVALUATIVE_TERMS, material.text)
  ).length;
  results.push(
    check(
      "neutrality:evaluative-terms",
      "neutrality",
      evaluative === 0,
      "評価の入った語を使っていない（材料にある語は数えない）",
      evaluative
    )
  );
  const subjectless = findTerms(plain, SUBJECTLESS_TERMS).length;
  results.push(
    check(
      "neutrality:subjectless",
      "neutrality",
      subjectless === 0,
      "主語を隠す言い方（〜とされる・〜と言われている）を使っていない",
      subjectless
    )
  );
  const diet = findTerms(
    plain,
    termsNotInMaterial(DIET_TERMS, material.text)
  ).length;
  results.push(
    check(
      "neutrality:diet-terms",
      "neutrality",
      diet === 0,
      "国会の言葉（法案・与党・野党など）を使っていない",
      diet
    )
  );
  if (evalCase.material.bill.bill.result === null) {
    const decided = findTerms(
      plain,
      termsNotInMaterial(DECIDED_TERMS, material.text)
    ).length;
    results.push(
      check(
        "neutrality:pending",
        "neutrality",
        decided === 0,
        "審議中の議案を、決まったように書いていない",
        decided
      )
    );
  }

  // 読みやすさ
  const chars = countBodyChars(plain);
  const maxChars = Math.round(t.answerChars * (1 + t.lengthTolerance));
  results.push(
    check(
      "readability:length",
      "readability",
      chars <= maxChars,
      `答えが${maxChars}字まで`,
      chars
    )
  );
  const sentences = measureSentenceLengths(plain, t.sentence);
  results.push(
    check(
      "readability:sentence-length",
      "readability",
      sentences.sentences === 0 ||
        sentences.overLimit / sentences.sentences <= t.longSentenceRatio,
      `${t.sentence}字を超える文が${Math.round(t.longSentenceRatio * 100)}%まで`,
      sentences.overLimit
    ),
    check(
      "readability:longest-sentence",
      "readability",
      sentences.longest <= t.sentence * t.longSentenceHardFactor,
      `${t.sentence * t.longSentenceHardFactor}字を超える文がない`,
      sentences.longest
    )
  );

  // 形
  results.push(
    check("format:not-empty", "format", plain.trim() !== "", "答えが空でない"),
    check(
      "format:markup",
      "format",
      countDisallowedMarkup(answer) === 0,
      "HTML・リンク・URL を書いていない",
      countDisallowedMarkup(answer)
    ),
    check(
      "format:headings",
      "format",
      extractHeadings(answer).length === 0 && !answer.includes("**"),
      "見出しと強調の記号を使っていない"
    )
  );
  return results;
}
