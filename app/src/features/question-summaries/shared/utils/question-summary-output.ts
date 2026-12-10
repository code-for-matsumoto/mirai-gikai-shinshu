import { z } from "zod";
import { normalizeForSearch } from "#src/features/ai-drafts/shared/utils/draft-output.ts";
import { createCopyingMeter } from "#src/features/ai-evals/shared/utils/eval-text.ts";
import {
  type AiQuestionSummaryItem,
  MAX_QUESTION_SUMMARY_ANSWER_LENGTH,
  MAX_QUESTION_SUMMARY_ANSWERS,
  MAX_QUESTION_SUMMARY_EXCERPTS,
  MAX_QUESTION_SUMMARY_HEADING_LENGTH,
  MAX_QUESTION_SUMMARY_ITEMS,
  MAX_QUESTION_SUMMARY_QUESTION_LENGTH,
  MAX_QUESTION_SUMMARY_RESPONDER_LENGTH,
  QUESTION_SUMMARY_COPY_NGRAM,
} from "../types/question-summary-values.ts";
import {
  extractMinutesSpeakerNames,
  findPersonalNames,
} from "./minutes-names.ts";

/*
 * モデルに返させる形（構造化出力）と、返ってきたものの検査。
 *
 * モデルに渡す形には、長さなどの制約を書かない（プロバイダによって使えない JSON Schema の
 * 指定があるため）。長さ・通告の項目の番号・抜き出し・写し・名前は、ここで確かめる。
 */

const answerSchema = z.object({
  responder: z
    .string()
    .describe("答えた人の役職（会議録の発言者の役職のとおり。名前は書かない）"),
  answer: z.string().describe("どう答えたか"),
});

const itemSchema = z.object({
  heading: z.string().describe("項目の見出し"),
  noticeTopicNumber: z
    .number()
    .int()
    .describe(
      "どの発言通告の項目についてか（1から）。どれにも当たらなければ 0"
    ),
  question: z.string().describe("何を聞いたか"),
  answers: z.array(answerSchema).describe("だれがどう答えたか"),
  excerpts: z
    .array(z.string())
    .describe("もとにした会議録の箇所を、会議録の文字のとおりに抜き出したもの"),
});

/** モデルに返させる形。 */
export const questionSummaryOutputSchema = z.object({
  items: z.array(itemSchema).describe("質問の項目ごとの要約"),
  gaps: z
    .array(z.string())
    .describe("会議録で確かめられなかったこと・気をつけること。なければ空"),
});

export type QuestionSummaryOutput = z.infer<typeof questionSummaryOutputSchema>;

/** 検査に使う、呼び出しの材料（本文そのものは、ここから外に出さない）。 */
export type QuestionSummaryCheckInput = {
  /** 貼った会議録の本文。 */
  minutesText: string;
  /** 発言通告の項目の見出し（番号の順）。 */
  noticeTopics: string[];
  /** 質問した議員の名前（名前の検査で数えない）。 */
  speakerName: string;
};

export type QuestionSummaryCheckResult =
  | { ok: true; items: AiQuestionSummaryItem[]; gaps: string[] }
  | {
      ok: false;
      /** 問題の一覧。決まった文だけで、モデルが返した本文は入れない。 */
      problems: string[];
    };

function clean(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

/** 項目の文（見出し・何を聞いたか・答えた人・答え）をつなげたもの（写しと名前を見るため）。 */
export function itemText(item: {
  heading: string;
  question: string;
  answers: { responder: string; answer: string }[];
}): string {
  return [
    item.heading,
    item.question,
    ...item.answers.flatMap((answer) => [answer.responder, answer.answer]),
  ].join("\n");
}

/**
 * モデルが返したものを確かめる。
 * 形が違う・項目がない・空の欄がある・長すぎるときは、失敗にする（取り込めないため）。
 * 抜き出しが見つからない・写しが長い・名前が入っている、は失敗にせず、項目に印を付けて残す
 * （管理者が確かめるときに目立たせる）。
 */
export function checkQuestionSummaryOutput(
  output: unknown,
  input: QuestionSummaryCheckInput
): QuestionSummaryCheckResult {
  const parsed = questionSummaryOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, problems: ["出力が決まった形になっていなかった"] };
  }
  const { items: rawItems, gaps } = parsed.data;
  const problems: string[] = [];
  if (rawItems.length === 0) {
    problems.push("項目が1つもなかった");
  }
  if (rawItems.length > MAX_QUESTION_SUMMARY_ITEMS) {
    problems.push(`項目が${MAX_QUESTION_SUMMARY_ITEMS}件を超えていた`);
  }
  const normalizedMinutes = normalizeForSearch(input.minutesText);
  const minutesNames = extractMinutesSpeakerNames(input.minutesText);
  const measureCopying = createCopyingMeter(
    [input.minutesText],
    QUESTION_SUMMARY_COPY_NGRAM
  );
  const items = rawItems.map((raw, index): AiQuestionSummaryItem => {
    const label = `項目${index + 1}`;
    const item = {
      heading: clean(raw.heading),
      noticeTopic:
        raw.noticeTopicNumber >= 1 &&
        raw.noticeTopicNumber <= input.noticeTopics.length
          ? input.noticeTopics[raw.noticeTopicNumber - 1]
          : null,
      question: clean(raw.question),
      answers: raw.answers.map((answer) => ({
        responder: clean(answer.responder),
        answer: clean(answer.answer),
      })),
    };
    const limits: [string, string, number][] = [
      [item.heading, "見出し", MAX_QUESTION_SUMMARY_HEADING_LENGTH],
      [item.question, "何を聞いたか", MAX_QUESTION_SUMMARY_QUESTION_LENGTH],
      ...item.answers.flatMap((answer): [string, string, number][] => [
        [answer.responder, "答えた人", MAX_QUESTION_SUMMARY_RESPONDER_LENGTH],
        [answer.answer, "答え", MAX_QUESTION_SUMMARY_ANSWER_LENGTH],
      ]),
    ];
    for (const [value, name, max] of limits) {
      if (value === "") {
        problems.push(`${label}の${name}が空だった`);
      } else if ([...value].length > max) {
        problems.push(`${label}の${name}が${max}文字を超えていた`);
      }
    }
    if (item.answers.length > MAX_QUESTION_SUMMARY_ANSWERS) {
      problems.push(
        `${label}の答えが${MAX_QUESTION_SUMMARY_ANSWERS}件を超えていた`
      );
    }
    const text = itemText(item);
    return {
      ...item,
      excerpts: raw.excerpts
        .map((excerpt) => excerpt.trim())
        .filter((excerpt) => excerpt !== "")
        .slice(0, MAX_QUESTION_SUMMARY_EXCERPTS)
        .map((excerpt) => {
          const needle = normalizeForSearch(excerpt);
          return {
            text: excerpt,
            found: needle.length > 0 && normalizedMinutes.includes(needle),
          };
        }),
      copiedRun: measureCopying(
        [item.question, ...item.answers.map((answer) => answer.answer)].join(
          "\n"
        )
      ).longestRun,
      personalNames: findPersonalNames(text, minutesNames, [input.speakerName]),
    };
  });
  if (problems.length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    items,
    gaps: gaps.map((gap) => gap.trim()).filter((gap) => gap !== ""),
  };
}

/** 管理画面に出す、確かめてほしい項目の数。 */
export function countQuestionSummaryWarnings(
  items: AiQuestionSummaryItem[],
  copiedRunMax: number
): {
  /** 抜き出しが会議録の中に見つからなかった（か、抜き出しがない）項目。 */
  excerptNotFound: number;
  /** 会議録と同じ文字の並びが長く続いた項目。 */
  copied: number;
  /** 会議録の発言者の名前が入っていた項目。 */
  withNames: number;
} {
  return {
    excerptNotFound: items.filter(
      (item) =>
        item.excerpts.length === 0 ||
        item.excerpts.some((excerpt) => !excerpt.found)
    ).length,
    copied: items.filter((item) => item.copiedRun > copiedRunMax).length,
    withNames: items.filter((item) => item.personalNames.length > 0).length,
  };
}

/** AI の下書きの項目から、要約の項目だけを取り出す（抜き出しと検査の結果を落とす）。 */
export function toSummaryItems(items: AiQuestionSummaryItem[]): {
  heading: string;
  noticeTopic: string | null;
  question: string;
  answers: { responder: string; answer: string }[];
}[] {
  return items.map((item) => ({
    heading: item.heading,
    noticeTopic: item.noticeTopic,
    question: item.question,
    answers: item.answers.map((answer) => ({
      responder: answer.responder,
      answer: answer.answer,
    })),
  }));
}
