/**
 * 議案の解説の列が取りうる値。DB の CHECK 制約（db/schema/bill-explanations.ts）と
 * TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 */

/**
 * 解説の詳しさ。1つの議案に、それぞれ1つまで。
 * - standard: ふつう（議会のことを知らない人向け。必ず書く）
 * - detailed: くわしく（中身を確かめたい人向け。閉会のあとに足してよい）
 */
export const EXPLANATION_LEVELS = ["standard", "detailed"] as const;
export type ExplanationLevel = (typeof EXPLANATION_LEVELS)[number];

/**
 * 解説がどう作られたか。公開ページに「AI が下書きし、人が確かめた」と出すのに使う。
 * - human: 人が書いた
 * - ai_draft: AI が下書きし、人が確かめて直した（下書きの生成は #34）
 */
export const EXPLANATION_ORIGINS = ["human", "ai_draft"] as const;
export type ExplanationOrigin = (typeof EXPLANATION_ORIGINS)[number];

/**
 * 公開の状態。published のときだけ、公開した版（published_ の列）を公開ページに出す。
 * 書きかけの版（headline などの列）は、公開しても公開ページには出ない。
 */
export const EXPLANATION_PUBLISH_STATUSES = ["draft", "published"] as const;
export type ExplanationPublishStatus =
  (typeof EXPLANATION_PUBLISH_STATUSES)[number];

/**
 * 公開の履歴の操作。
 * - published: 下書きから公開した
 * - updated: 公開中の解説を、書きかけの版で置き換えた
 * - unpublished: 非公開（下書き）に戻した
 */
export const EXPLANATION_PUBLISH_ACTIONS = [
  "published",
  "updated",
  "unpublished",
] as const;
export type ExplanationPublishAction =
  (typeof EXPLANATION_PUBLISH_ACTIONS)[number];

/** 解説の出典（1件）。編集の基準 5.3 の「資料の名前・出した者・リンク・確かめた日」。 */
export type ExplanationSource = {
  /** 資料の名前（「議案説明要旨」など）。 */
  title: string;
  /** 出した者（「長野県議会事務局」「長野県〇〇部」など）。 */
  publisher: string;
  /** 資料の URL（PDF なら PDF）。 */
  url: string;
  /** PDF のとき、その PDF が載っているページの URL。 */
  pageUrl: string | null;
  /** 確かめた日（`YYYY-MM-DD`）。 */
  checkedOn: string;
};

/** 1つの解説に付けられる出典の数の上限。 */
export const MAX_EXPLANATION_SOURCES = 15;
