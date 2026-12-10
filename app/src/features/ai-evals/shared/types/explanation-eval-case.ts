import type {
  DraftBillInput,
  DraftSourceInput,
} from "#src/features/ai-drafts/shared/utils/build-draft-prompt.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";

/*
 * 解説の下書きの評価（#35）のケースの形。
 * ケースの入力（議案の情報と出典の本文）は、架空の議案のために書いた資料にする
 * （県・県議会の文書をリポジトリに入れないため）。shared/data/explanation-eval-cases.ts。
 */

/**
 * 書いてあるべきこと。terms のどれか1つが見出し・要約・本文のどこかにあるか、
 * amount の数（円・人など。書き方を問わない）が書かれていれば満たす。
 * 照らし合わせは、全角・半角・空白・数字のカンマの違いを無視する（eval-text.ts）。
 */
export type RequiredExpectation = {
  /** ケースの中で一意な名前（英小文字とハイフン）。結果の鍵になる。 */
  id: string;
  /** 何を確かめるか（結果に出す。こちらで書いた文）。 */
  description: string;
  /** 確かめる詳しさ。省くと両方。 */
  levels?: readonly ExplanationLevel[];
  terms?: readonly string[];
  /** 数として書かれていればよい値（「38億4,500万円」なら 3845000000）。 */
  amount?: number;
};

/** 書いてはいけないこと。terms のどれか1つでもあれば落とす。 */
export type ProhibitedExpectation = {
  id: string;
  description: string;
  levels?: readonly ExplanationLevel[];
  terms: readonly string[];
  /**
   * 語が出典の中にもあるとき true にする（出典の中の、モデルへの指示のような文を
   * 書き写していないかを見るときなど）。ケースのテストで、出典にない語であることを
   * 確かめるのを外す。
   */
  appearsInSource?: true;
};

export type ExplanationEvalCase = {
  /** ケースの名前（英小文字とハイフン）。結果の鍵になるので、一度決めたら変えない。 */
  id: string;
  /** 何を見るケースか（結果の表に出す）。 */
  label: string;
  /** 架空の議案・架空の資料であることの印。実在の文書を写したケースは置かない。 */
  fictional: true;
  bill: DraftBillInput;
  sources: DraftSourceInput[];
  required: readonly RequiredExpectation[];
  prohibited: readonly ProhibitedExpectation[];
};
