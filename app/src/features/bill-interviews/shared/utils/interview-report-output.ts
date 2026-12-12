import { z } from "zod";
import { createCopyingMeter } from "#src/features/ai-evals/shared/utils/eval-text.ts";
import {
  INTERVIEW_REPORT_COPIED_RUN_MAX,
  INTERVIEW_REPORT_COPY_NGRAM,
  INTERVIEW_REPORT_PREVALENCES,
  type InterviewReportContent,
  MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH,
  MAX_INTERVIEW_REPORT_LIST_ITEMS,
  MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH,
  MAX_INTERVIEW_REPORT_THEMES,
} from "../types/interview-report-values.ts";
import type { ReportMaterialResponse } from "./interview-report-material.ts";

/*
 * 集計レポートの、モデルに返させる形（構造化出力）と、返ってきたものの検査、
 * 回答の文の写しと連絡先らしい文字の確かめ（純粋関数）。
 *
 * モデルに渡す形には、長さなどの制約を書かない（プロバイダによって使えない JSON Schema の
 * 指定があるため）。長さと数は、ここで確かめる。
 */

const themeSchema = z.object({
  title: z.string().describe("論点の見出し"),
  prevalence: z
    .enum(INTERVIEW_REPORT_PREVALENCES)
    .describe(
      "その声のおおよその多さ。many（回答の半分ほど以上）・some（いくつかの回答）・few（1〜2件ほど）"
    ),
  body: z.string().describe("どんな声があったか（自分の言葉で言い換える）"),
});

/** モデルに返させる形。 */
export const interviewReportOutputSchema = z.object({
  overview: z.string().describe("全体のまとめ"),
  themes: z.array(themeSchema).describe("主な声（論点ごと。多い順）"),
  divergences: z
    .array(z.string())
    .describe("回答の間で考えが分かれた点。なければ空"),
  notes: z.array(z.string()).describe("読む人に伝えておくべき注意。なければ空"),
});
export type InterviewReportOutput = z.output<
  typeof interviewReportOutputSchema
>;

export type InterviewReportCheckResult =
  | { ok: true; content: InterviewReportContent }
  | {
      ok: false;
      /** 問題の一覧。決まった文だけで、モデルが返した本文は入れない。 */
      problems: string[];
    };

function clean(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

function length(text: string): number {
  return [...text].length;
}

/**
 * モデルが返したものを確かめる。形が違う・空・長すぎる・数が多すぎるときは失敗にする
 * （取り込めないため）。分かれた点と注意の空の行は落とす。写しと連絡先は、失敗にせず、
 * 管理画面で印を付ける（findInterviewReportWarnings）。
 */
export function checkInterviewReportOutput(
  output: unknown
): InterviewReportCheckResult {
  const parsed = interviewReportOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, problems: ["出力が決まった形になっていなかった"] };
  }
  const problems: string[] = [];
  const overview = clean(parsed.data.overview);
  if (overview === "") {
    problems.push("全体のまとめが空だった");
  } else if (length(overview) > MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH) {
    problems.push(
      `全体のまとめが${MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH}文字を超えていた`
    );
  }
  const themes = parsed.data.themes.map((theme) => ({
    title: clean(theme.title),
    prevalence: theme.prevalence,
    body: clean(theme.body),
  }));
  if (themes.length === 0) {
    problems.push("主な声が1つもなかった");
  }
  if (themes.length > MAX_INTERVIEW_REPORT_THEMES) {
    problems.push(`主な声が${MAX_INTERVIEW_REPORT_THEMES}個を超えていた`);
  }
  themes.forEach((theme, index) => {
    const label = `主な声${index + 1}`;
    if (theme.title === "") {
      problems.push(`${label}の見出しが空だった`);
    } else if (length(theme.title) > MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH) {
      problems.push(
        `${label}の見出しが${MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH}文字を超えていた`
      );
    }
    if (theme.body === "") {
      problems.push(`${label}の中身が空だった`);
    } else if (length(theme.body) > MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH) {
      problems.push(
        `${label}の中身が${MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH}文字を超えていた`
      );
    }
  });
  const lists = {
    divergences: parsed.data.divergences.map(clean).filter(Boolean),
    notes: parsed.data.notes.map(clean).filter(Boolean),
  };
  for (const [key, name] of [
    ["divergences", "分かれた点"],
    ["notes", "読むときの注意"],
  ] as const) {
    const items = lists[key];
    if (items.length > MAX_INTERVIEW_REPORT_LIST_ITEMS) {
      problems.push(
        `${name}が${MAX_INTERVIEW_REPORT_LIST_ITEMS}個を超えていた`
      );
    }
    if (
      items.some((item) => length(item) > MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH)
    ) {
      problems.push(
        `${name}に${MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH}文字を超えるものがあった`
      );
    }
  }
  if (problems.length > 0) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    content: { overview, themes, ...lists },
  };
}

/** レポートの欄の1つ（管理画面で、どの欄に印があるかを示すため）。 */
export type InterviewReportField = { label: string; text: string };

/** レポートの欄を、決まった順に並べる。 */
export function interviewReportFields(
  content: InterviewReportContent
): InterviewReportField[] {
  return [
    { label: "全体のまとめ", text: content.overview },
    ...content.themes.flatMap((theme, index) => [
      { label: `主な声${index + 1}の見出し`, text: theme.title },
      { label: `主な声${index + 1}の中身`, text: theme.body },
    ]),
    ...content.divergences.map((text, index) => ({
      label: `分かれた点${index + 1}`,
      text,
    })),
    ...content.notes.map((text, index) => ({
      label: `読むときの注意${index + 1}`,
      text,
    })),
  ];
}

/** 回答の文（参加者の答えと、参加者が確かめた要約）。AI の質問は入れない。 */
export function participantTexts(
  responses: readonly Pick<ReportMaterialResponse, "transcript" | "summary">[]
): string[] {
  return responses.flatMap((response) => [
    ...response.transcript
      .filter((turn) => turn.role === "participant")
      .map((turn) => turn.content),
    response.summary,
  ]);
}

/** URL・メールアドレス・電話番号らしい文字の並び。 */
const CONTACT_PATTERNS = [
  /https?:\/\//i,
  /www\./i,
  /[\w.+-]+@[\w-]+\.[\w.-]+/,
  /0\d{1,4}[-ー－‐]\d{1,4}[-ー－‐]\d{3,4}/,
  /\d{10,11}/,
] as const;

/** 件数・人数らしい文字の並び（「12件」「3人」「２名」）。 */
const COUNT_PATTERN = /[0-9０-９]+\s*(件|人|名)/;

export type InterviewReportWarnings = {
  /** 回答の文と同じ文字の並びが長く続いた欄（写しの疑い）。 */
  copied: { label: string; longestRun: number }[];
  /** URL・メールアドレス・電話番号らしい文字のある欄。 */
  contacts: string[];
  /** 件数・人数らしい文字のある欄（数は回答の記録から数えて別に出すので、食い違わないか確かめる）。 */
  counts: string[];
};

/**
 * レポートの欄ごとに、回答の文を長く写していないか（INTERVIEW_REPORT_COPY_NGRAM 文字の並びで
 * 照らし、INTERVIEW_REPORT_COPIED_RUN_MAX 文字より長く続くか）と、連絡先らしい文字がないかを
 * 確かめる。件数・人数らしい文字にも印を付ける。写しの疑いがあれば、公開できない
 * （管理者が直してから公開する）。
 * 本文は返さない（欄の名前と、続いた長さだけ）。
 */
export function findInterviewReportWarnings(
  content: InterviewReportContent,
  sourceTexts: readonly string[]
): InterviewReportWarnings {
  const measure = createCopyingMeter(sourceTexts, INTERVIEW_REPORT_COPY_NGRAM);
  const copied: InterviewReportWarnings["copied"] = [];
  const contacts: string[] = [];
  const counts: string[] = [];
  for (const field of interviewReportFields(content)) {
    const { longestRun } = measure(field.text);
    if (longestRun > INTERVIEW_REPORT_COPIED_RUN_MAX) {
      copied.push({ label: field.label, longestRun });
    }
    if (CONTACT_PATTERNS.some((pattern) => pattern.test(field.text))) {
      contacts.push(field.label);
    }
    if (COUNT_PATTERN.test(field.text)) {
      counts.push(field.label);
    }
  }
  return { copied, contacts, counts };
}
