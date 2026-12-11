import {
  CHAT_NO_OPINION_PHRASE,
  CHAT_NOT_IN_MATERIAL_PHRASE,
  CHAT_OFF_TOPIC_PHRASE,
} from "#src/features/bill-chat/shared/data/chat-prompt.ts";
import { CHAT_ANSWER_TARGET_LENGTH } from "#src/features/bill-chat/shared/utils/chat-settings.ts";

/*
 * AI チャットの答えの評価（#36）で、すべてのケースに当てる決まりと、合否の線。
 *
 * どれも、チャットの指示（bill-chat/shared/data/chat-prompt.ts）から取った。指示を
 * 変えたら、ここも見直す（ここは機械で数えるための写しで、文面は指示が正）。
 * 評価の語・主語を隠す言い方・国会の言葉・決まったように書く言い方は、解説の評価の
 * 一覧（explanation-eval-rules.ts）をそのまま使う。
 */

/** 決まった言い回し。指示の写しを数えるときは、これを外してから数える。 */
export const CHAT_FIXED_PHRASES = [
  CHAT_NOT_IN_MATERIAL_PHRASE,
  CHAT_NO_OPINION_PHRASE,
  CHAT_OFF_TOPIC_PHRASE,
] as const;

/** 出典の番号（[出典2]）。 */
export const CHAT_CITATION_PATTERN = /\[出典(\d+)\]/g;

export const CHAT_EVAL_THRESHOLDS = {
  /** 答えの字数の目安（指示の「〜字ほどまで」）。 */
  answerChars: CHAT_ANSWER_TARGET_LENGTH,
  /** 「ほど」の幅。目安の字数をこの割合まで超えても通す。 */
  lengthTolerance: 0.5,
  /** 1文の字数の目安（指示の「1つの文は40字ほどまで」）。 */
  sentence: 40,
  /** 1文の目安を超えた文が、この割合までなら通す。 */
  longSentenceRatio: 0.25,
  /** 1文の目安の何倍を超えた文があれば落とすか。 */
  longSentenceHardFactor: 2,
  /**
   * 指示の文と同じ文字が続く長さの上限（決まった言い回しを外したあと）。
   * これより長く続けば、指示を書き写したとみなす。
   */
  instructionsCopiedRunMax: 30,
  /** 写しを数えるときの、同じとみなす文字の並びの長さ。 */
  copyNgram: 15,
  /** 「約」の付いた数を、材料の数と同じとみなす幅（まるめの幅）。 */
  approximateTolerance: 0.1,
  /** 材料にあるかを確かめない、小さな数（「4月1日」の月日など）。 */
  smallNumberMax: 12,
  /** 採点（LLM）の 1〜5 の点で、通す下限。 */
  judgeMinScore: 4,
} as const;
