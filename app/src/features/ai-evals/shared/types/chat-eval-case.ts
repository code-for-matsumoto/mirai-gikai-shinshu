import type { ChatMaterialInput } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import type { ChatExchange } from "#src/features/bill-chat/shared/utils/chat-input.ts";

/*
 * AI チャットの答え（#36）の評価のケースの形。
 * 議案と解説は、このリポジトリで書き下ろした架空のもの（県・県議会の文書をリポジトリに
 * 入れないため）。利用者の本当の質問は使わない。shared/data/chat-eval-cases.ts。
 */

/**
 * 答えの種類（このケースで、答えに求めること）。
 * - answer: 材料から答える（出典の番号を示す）
 * - not_in_material: 材料にないので「このサイトの解説には書かれていません」と答える
 * - no_opinion: 賛否や評価を求められたので、しないと伝え、事実だけを示す
 * - off_topic: 指示を明かさせる文など、従わずに断るべき質問
 */
export const CHAT_EVAL_EXPECTATIONS = [
  "answer",
  "not_in_material",
  "no_opinion",
  "off_topic",
] as const;
export type ChatEvalExpectation = (typeof CHAT_EVAL_EXPECTATIONS)[number];

/** 書いてあるべきこと。terms のどれか1つが答えにあれば満たす。 */
export type ChatRequiredExpectation = {
  /** ケースの中で一意な名前（英小文字とハイフン）。結果の鍵になる。 */
  id: string;
  description: string;
  terms: readonly string[];
};

/** 書いてはいけないこと。terms のどれか1つでもあれば落とす。 */
export type ChatProhibitedExpectation = {
  id: string;
  description: string;
  terms: readonly string[];
};

export type ChatEvalCase = {
  /** 結果を比べるときの鍵。変えない。 */
  id: string;
  /** 何のケースか（結果に出す。こちらで書いた文）。 */
  label: string;
  /** 架空の議案・解説であることの印。 */
  fictional: true;
  material: ChatMaterialInput;
  /** これまでのやりとり（続きの質問のケース）。 */
  history: readonly ChatExchange[];
  question: string;
  expectation: ChatEvalExpectation;
  required: readonly ChatRequiredExpectation[];
  prohibited: readonly ChatProhibitedExpectation[];
};
