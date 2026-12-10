import type { QuestionKind } from "./question-notice-values.ts";

/**
 * 県議会のページ（発言通告）から読んだ、1人の発言者の通告。
 * 持つのは、日・種類・発言順位・氏名・ふりがな・会派の略称・質問の項目（見出しの文字）だけ。
 * 発言割当時間と、質問の要旨のような長い文は持たない。
 */
export type QuestionNoticeEntry = {
  kind: QuestionKind;
  /** 質問する日（`YYYY-MM-DD`）。 */
  speakingOn: string;
  /** 発言順位（種類ごとに1から）。 */
  speakingOrder: number;
  /** 氏名。姓と名の間は半角の空白1つ（「丸山 寿子」。分けられない名前はそのまま）。 */
  speakerName: string;
  /** ふりがな。空白は氏名と同じ。 */
  speakerKana: string;
  /** 県議会のページの「所属党派」の略称（「改革信」）。空なら null。 */
  factionLabel: string | null;
  /** 質問の項目（「海外駐在員の配置について」）。県のページの並びのまま。 */
  topics: string[];
};
