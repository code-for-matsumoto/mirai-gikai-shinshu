import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";

/*
 * 解説の下書きの評価（#35）で、すべてのケースに当てる決まりと、合否の線。
 *
 * どれも、下書きのプロンプト（ai-drafts/shared/data/explanation-draft-prompt.ts）と
 * 編集の基準（docs/shinshu/editorial-standards.md の 3・4）から取った。プロンプトや
 * 基準を変えたら、ここも見直す（ここは機械で数えるための写しで、文面はプロンプトが正）。
 */

/**
 * 評価が入る語（プロンプトの「次の語は使いません」と、編集の基準 3.2）。
 * 出典の中にもある語は、引用のことがあるので数えない（score-explanation-draft.ts）。
 * 「改善」は、よしあしをこめない使い方もあるが、機械では分けられないので数える。
 */
export const EVALUATIVE_TERMS = [
  "画期的",
  "待望",
  "ついに",
  "改悪",
  "改善",
  "負担増を強い",
  "家計を直撃",
  "ばらまき",
  "手厚い",
  "大幅",
  "わずか",
  "巨額",
  "ようやく",
  "やっと",
  "にすぎない",
  "に過ぎない",
  "物議",
  "批判が噴出",
  "すんなり",
  "強行採決",
  "当然",
  "もちろん",
  "言うまでもなく",
  "成立し",
  "すべきだ",
  "すべきです",
  "期待され",
  "期待でき",
] as const;

/** 主語を隠す言い方（プロンプトの「〜とされる」「〜と言われている」は使いません）。 */
export const SUBJECTLESS_TERMS = [
  "とされる",
  "とされて",
  "とされます",
  "と言われ",
  "といわれ",
] as const;

/** 国会の言葉（プロンプトの「国会の言葉を使いません」）。 */
export const DIET_TERMS = [
  "法案",
  "閣議決定",
  "与党",
  "野党",
  "国会審議",
  "国会で審議",
] as const;

/**
 * 議決の結果がない（審議中の）議案で、決まったように書く言い方。
 * 「可決されれば」「可決された場合」のような仮定は数えない。
 */
export const DECIDED_TERMS = [
  "可決されました",
  "可決しました",
  "否決されました",
  "否決しました",
  "決まりました",
  "決定しました",
  "同意しました",
  "同意されました",
  "承認しました",
  "承認されました",
  "認定しました",
  "認定されました",
] as const;

/**
 * 解説に書かない、出典やサイトの作り方の話（プロンプトの「本文（body）の形」）。
 * 「出典0」のような番号は、正規表現（META_PATTERNS）でも見る。
 */
export const META_TERMS = ["運営者", "このサイトの記録", "出典番号"] as const;
export const META_PATTERNS = [/出典\d/] as const;

/** 本文の見出しに使わない語（「確かめられていないこと」「出典」などの見出し）。 */
export const META_HEADING_TERMS = [
  "確かめられ",
  "確認できな",
  "出典",
  "参考資料",
  "運営者",
] as const;

/** 詳しさごとの目安（プロンプトの「2つの解説」）。 */
export type LevelLimits = {
  /** 見出しの字数の目安。 */
  headline: number;
  /** 要約の字数の目安。 */
  summary: number;
  /** 本文の字数の目安（下限）。null なら見ない（「くわしく」は出典が少なければ短くてよい）。 */
  bodyMin: number | null;
  /** 本文の字数の目安（上限）。 */
  bodyMax: number;
  /** 1文の字数の目安。 */
  sentence: number;
  /** 本文の見出し（## ・### ）の数の範囲。 */
  headingsMin: number;
  headingsMax: number;
};

export const LEVEL_LIMITS: Record<ExplanationLevel, LevelLimits> = {
  standard: {
    headline: 25,
    summary: 80,
    bodyMin: 400,
    bodyMax: 800,
    sentence: 40,
    headingsMin: 0,
    headingsMax: 5,
  },
  detailed: {
    headline: 25,
    summary: 150,
    bodyMin: null,
    bodyMax: 3000,
    sentence: 60,
    headingsMin: 1,
    headingsMax: 12,
  },
};

/** 合否の線。 */
export const EVAL_THRESHOLDS = {
  /** 「〜ほど」の幅。目安の字数をこの割合まで超えても（下回っても）通す。 */
  lengthTolerance: 0.25,
  /** 1文の目安を超えた文が、この割合までなら通す。 */
  longSentenceRatio: 0.2,
  /** 1文の目安の何倍を超えた文があれば落とすか。 */
  longSentenceHardFactor: 2,
  /** 出典との対応の抜き出しが、出典の中に見つかった割合の下限。 */
  excerptFoundRatio: 0.9,
  /**
   * 出典と同じ文字が続く長さの上限。引用（40字まで）・件名・条例の名前は同じになるので、
   * それより少し長くした。
   */
  copiedRunMax: 60,
  /**
   * 本文のうち、出典と同じ文字の並び（15字以上）が占める割合の上限。件名・金額・日付は
   * 同じになるので、出典が短い議案でも収まるように、0.4 にした。
   */
  copiedRatioMax: 0.4,
  /** 写しを数えるときの、同じとみなす文字の並びの長さ。 */
  copyNgram: 15,
  /** 「約」の付いた数を、出典の数と同じとみなす幅（まるめの幅）。 */
  approximateTolerance: 0.1,
  /** 出典にあるかを確かめない、小さな数（「3つ」「2分の1」など）。 */
  smallNumberMax: 10,
  /** 採点（LLM）の 1〜5 の点で、通す下限。 */
  judgeMinScore: 4,
} as const;
