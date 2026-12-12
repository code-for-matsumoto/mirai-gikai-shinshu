import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { InterviewStance } from "./interview-values.ts";

/*
 * AI インタビューの集計レポート（#89）の列が取りうる値・形・上限。
 * DB の CHECK 制約（db/schema/interviews.ts）と TypeScript の型の両方を、ここから作る。
 */

/**
 * レポートを作るモデル。管理者がボタンを押したときだけ、1つのインタビューに数回しか
 * 呼ばないので、質のよいもの（解説の下書き・質問の要約と同じ Claude Sonnet 5.5）にする。
 * 多くの回答を読み、少数の声を落とさずにまとめる仕事なので、速さより質を優先する。
 */
export const INTERVIEW_REPORT_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/** レポートの公開の状態。 */
export const INTERVIEW_REPORT_PUBLISH_STATUSES = [
  "draft",
  "published",
] as const;
export type InterviewReportPublishStatus =
  (typeof INTERVIEW_REPORT_PUBLISH_STATUSES)[number];

/**
 * 主な声の、おおよその多さ。AI に件数を数えさせず、決まった言い方のどれかを選ばせる
 * （公開ページでは「多くの回答」「いくつかの回答」「少数の回答」と出す）。
 */
export const INTERVIEW_REPORT_PREVALENCES = ["many", "some", "few"] as const;
export type InterviewReportPrevalence =
  (typeof INTERVIEW_REPORT_PREVALENCES)[number];

/** 主な声（論点ごとに、どんな声があったか）。 */
export type InterviewReportTheme = {
  title: string;
  prevalence: InterviewReportPrevalence;
  body: string;
};

/**
 * レポートの本文（AI が作り、管理者が直す）。回答の文をそのまま写さない。
 * - overview: 全体のまとめ
 * - themes: 主な声（論点ごと）
 * - divergences: 意見が分かれた点
 * - notes: 読むときの注意（AI が気づいたこと。決まった注意は画面がいつも出す）
 */
export type InterviewReportContent = {
  overview: string;
  themes: InterviewReportTheme[];
  divergences: string[];
  notes: string[];
};

/** 立場を選ばなかった回答を数える鍵。 */
export const INTERVIEW_REPORT_NO_STANCE = "none" as const;
export type InterviewReportStanceKey =
  | InterviewStance
  | typeof INTERVIEW_REPORT_NO_STANCE;

/**
 * レポートの材料にした回答の数え（DB から数える。AI に数えさせない）。
 * レポートを作ったときの材料の値で、公開ページに出す。
 */
export type InterviewReportStats = {
  responseCount: number;
  /** 材料にした回答のうち、いちばん早く・遅く受け付けた日時（UTC）。 */
  firstSubmittedAt: string;
  lastSubmittedAt: string;
  stanceCounts: Record<InterviewReportStanceKey, number>;
};

/** 含める回答がこれより少ないときは、作る前と公開ページに注意を出す（止めはしない）。 */
export const INTERVIEW_REPORT_FEW_RESPONSES = 10;

/**
 * レポートを公開できる、材料にした回答の最低の数（2026-12-12 に運営者が決めた）。
 * これより少ないと、立場ごとの件数が「1件・1件・1件」のように出て、1人ずつの声に近くなるため。
 * これより少なくても下書きは作れる（公開だけを止める）。DB の CHECK 制約でも、公開した版の
 * 件数がこれ以上であることを縛る（db/schema/interviews.ts）。
 */
export const INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES = 5;

/**
 * 1回のレポートの材料にできる回答の数と、文字数（要約と対話の文字の合計）の上限。
 * 超えるときは作らない（黙って一部だけで作らないため）。管理画面に、超えていることを出す。
 * 文字数の上限は、Claude の入力に十分に入り、1回の費用の目安が $0.5 ほどに収まる量にした。
 */
export const MAX_INTERVIEW_REPORT_RESPONSES = 300;
export const MAX_INTERVIEW_REPORT_MATERIAL_LENGTH = 150_000;

/** レポートの欄の長さと数の上限（文字）。 */
export const MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH = 800;
export const MAX_INTERVIEW_REPORT_THEMES = 8;
export const MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH = 60;
export const MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH = 400;
export const MAX_INTERVIEW_REPORT_LIST_ITEMS = 5;
export const MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH = 200;

/**
 * AI に頼む長さ（文字）。モデルは文字数を数えるのが苦手で、頼んだ長さを少し超えることがあるので、
 * 上限（超えると失敗にする）より短く頼む。
 */
export const INTERVIEW_REPORT_TARGET_OVERVIEW_LENGTH = 500;
export const INTERVIEW_REPORT_TARGET_THEME_TITLE_LENGTH = 30;
export const INTERVIEW_REPORT_TARGET_THEME_BODY_LENGTH = 200;
export const INTERVIEW_REPORT_TARGET_LIST_ITEM_LENGTH = 100;

/**
 * 回答の文の写しを見る長さ。回答と同じ文字の並び（INTERVIEW_REPORT_COPY_NGRAM 文字の並びで
 * 照らす）が INTERVIEW_REPORT_COPIED_RUN_MAX 文字より長く続いたら、写しの疑いの印を付け、
 * 公開できないようにする。質問の要約（会議録。40文字）より短くしたのは、1人の答えは短く、
 * 25文字ほど続けば、その人の言い回しをそのまま載せたことになるため。
 */
export const INTERVIEW_REPORT_COPY_NGRAM = 12;
export const INTERVIEW_REPORT_COPIED_RUN_MAX = 24;

/** モデルの出力の上限（推論の分を含む）。 */
export const INTERVIEW_REPORT_MAX_OUTPUT_TOKENS = 16_000;
