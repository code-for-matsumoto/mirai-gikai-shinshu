/**
 * 一般質問・代表質問の要約（#38）の値。DB の CHECK 制約（db/schema/question-summaries.ts）と
 * TypeScript の型の両方を、ここの配列から作る。
 *
 * 要約は、発言通告（#23）の1人分（会期・種類・発言者の鍵）に1つ。会議録（県のサイトの PDF）を
 * 読んで、項目ごとに「何を聞いたか」「だれ（役職）がどう答えたか」を短く書いたもの。
 * 会議録の本文は持たない（AI に渡す間だけ置き、終わったら消す）。
 */
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";

/**
 * 要約を作るモデル。解説の下書き（AI_DRAFT_MODEL）と同じ理由で Claude Sonnet 5.5 にした
 * （日本語の文と構造化出力が安定していて、Opus の半分の単価）。変えるときは、単価
 * （ai-model-prices.ts）があるモデルにする。
 */
export const QUESTION_SUMMARY_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/**
 * 公開の状態。published のときだけ、公開した版（published_ の列）を公開ページに出す。
 * 書きかけの版は、公開しても公開ページには出ない（議案の解説と同じ）。
 */
export const QUESTION_SUMMARY_PUBLISH_STATUSES = [
  "draft",
  "published",
] as const;
export type QuestionSummaryPublishStatus =
  (typeof QUESTION_SUMMARY_PUBLISH_STATUSES)[number];

/**
 * 要約がどう作られたか。公開ページに「AI の下書きをもとにした」と出すのに使う。
 * - human: 人が書いた
 * - ai_draft: AI が下書きし、人が会議録と照らし合わせて直した
 */
export const QUESTION_SUMMARY_ORIGINS = ["human", "ai_draft"] as const;
export type QuestionSummaryOrigin = (typeof QUESTION_SUMMARY_ORIGINS)[number];

/**
 * AI に要約を作らせた実行の状態。
 * - running: Workflow が動いている（会議録の本文を DB に置いている）
 * - succeeded: 下書きができた
 * - failed: 失敗した（失敗の内容に、会議録や下書きの本文は入れない）
 */
export const QUESTION_SUMMARY_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
] as const;
export type QuestionSummaryRunStatus =
  (typeof QUESTION_SUMMARY_RUN_STATUSES)[number];

/** 1つの要約の項目の数の上限（通告の項目は、多い人で10ほど）。 */
export const MAX_QUESTION_SUMMARY_ITEMS = 12;
/** 1つの項目に書ける、答えた人の数の上限。 */
export const MAX_QUESTION_SUMMARY_ANSWERS = 4;
/** 項目の見出しの長さ（文字）。 */
export const MAX_QUESTION_SUMMARY_HEADING_LENGTH = 40;
/** 「何を聞いたか」の長さ（文字）。 */
export const MAX_QUESTION_SUMMARY_QUESTION_LENGTH = 300;
/** 答えた人（役職）の長さ（文字）。 */
export const MAX_QUESTION_SUMMARY_RESPONDER_LENGTH = 40;
/** 「どう答えたか」の長さ（文字）。 */
export const MAX_QUESTION_SUMMARY_ANSWER_LENGTH = 300;
/**
 * 貼る会議録の本文の長さ（文字）。1人分の一般質問（質問と答弁）は、令和8年9月定例会の
 * 会議録で1万〜2万字ほど。代表質問はもっと長いので、余裕をみた。
 */
export const MAX_MINUTES_TEXT_LENGTH = 40_000;
/** 会議録から抜き出す箇所の長さの目安（プロンプトで伝える）。 */
export const QUESTION_SUMMARY_EXCERPT_LENGTH = 60;
/** 1つの項目で、会議録から抜き出す箇所の数の上限（それより多ければ切り詰める）。 */
export const MAX_QUESTION_SUMMARY_EXCERPTS = 4;
/**
 * 要約の文が、会議録と同じ文字の並びを続けてよい長さ（形をそろえたあとの字数）。
 * これより長く同じなら、管理画面で「写しかもしれない」と知らせる。役職・事業の名前・
 * 通告の見出しは同じになるので、少し長めにした。
 */
export const QUESTION_SUMMARY_COPIED_RUN_MAX = 40;
/** 写しを数えるときの、同じとみなす文字の並びの長さ（ai-evals と同じ）。 */
export const QUESTION_SUMMARY_COPY_NGRAM = 15;
/** AI の下書き（会議録からの抜き出しを含む）を残す日数。過ぎたら消す。 */
export const AI_QUESTION_SUMMARY_DRAFT_RETENTION_DAYS = 30;

/** 答えた人と、どう答えたか。答えた人は役職で書く（「知事」「教育長」「健康福祉部長」）。 */
export type QuestionSummaryAnswer = {
  responder: string;
  answer: string;
};

/**
 * 要約の1項目。
 * - heading: 項目の見出し（短く）
 * - noticeTopic: 発言通告の項目の見出し（どの通告の項目についてか）。結びつけないなら null。
 *   通告の項目の行は版ごとに作り直されるので、id ではなく見出しの文字で持つ
 * - question: 何を聞いたか
 * - answers: だれ（役職）がどう答えたか
 */
export type QuestionSummaryItem = {
  heading: string;
  noticeTopic: string | null;
  question: string;
  answers: QuestionSummaryAnswer[];
};

/**
 * 要約のもとにした会議録（県のサイトの PDF）。公開ページの出典になる。
 * - title: 会議録の名前（「令和8年9月定例会 会議録 第5号（10月2日）」）
 * - url: PDF の URL
 * - pageUrl: PDF が載っているページの URL
 * - pdfPageFrom・pdfPageTo: その議員の質問と答弁が載っている、PDF のページの範囲
 *   （PDF のビューアーで開いたときのページ。印刷されたページ番号ではない）
 * - checkedOn: 会議録を確かめた日（`YYYY-MM-DD`。公開ページの「最終確認日」）
 */
export type MinutesSource = {
  title: string;
  url: string;
  pageUrl: string;
  pdfPageFrom: number;
  pdfPageTo: number;
  checkedOn: string;
};

/** 会議録の出し手（公開ページの出典に出す）。 */
export const MINUTES_PUBLISHER = "長野県議会";

/**
 * AI が作った要約の1項目。要約の項目に、会議録から抜き出した箇所（管理者が見比べるため。
 * 公開しない）と、機械で確かめた結果を足したもの。
 * - excerpts: 抜き出した箇所と、それが貼った本文の中に実際にあったか
 * - copiedRun: 項目の文が、会議録と同じ文字の並びを続けた最長の長さ（写しの目安）
 * - personalNames: 項目の文に入っていた、会議録の発言者の名前（県の職員など。議員本人を除く）
 */
export type AiQuestionSummaryItem = QuestionSummaryItem & {
  excerpts: { text: string; found: boolean }[];
  copiedRun: number;
  personalNames: string[];
};
