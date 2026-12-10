/**
 * テーマ（子育て・医療・福祉など）の値の決まり。
 * DB の CHECK 制約（db/schema/themes.ts）と、管理画面のフォームの検証の両方で使う。
 */

/** テーマの URL（`/themes/<slug>`）に使う文字の長さ。 */
export const THEME_SLUG_MAX_LENGTH = 40;
/** テーマの名前の長さ（トップのボタンに収まる長さ）。 */
export const THEME_NAME_MAX_LENGTH = 20;
/** テーマの短い説明の長さ（テーマの一覧とテーマのページに出す）。 */
export const THEME_DESCRIPTION_MAX_LENGTH = 120;
/** 並び順の範囲。小さいほど先に出す。 */
export const THEME_SORT_ORDER_MAX = 9999;
