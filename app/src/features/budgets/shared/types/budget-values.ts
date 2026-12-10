/**
 * 当初予算（#37）の列が取りうる値。DB の CHECK 制約（db/schema/budgets.ts）と
 * TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 *
 * 金額は、県の資料（「当初予算案の概要」の表）と同じ千円の単位の整数で持つ
 * （列の名前の末尾を `_thousand_yen` にする）。浮動小数にしない。
 */

/**
 * いつの時点の数字か。
 * - proposed: 知事が県議会に出した当初予算案（議決の前）。2月定例会の初めに発表される
 * - enacted: 県議会が議決した当初予算。案を修正して議決したときは、議決後の数字にする
 */
export const BUDGET_STAGES = ["proposed", "enacted"] as const;
export type BudgetStage = (typeof BUDGET_STAGES)[number];

/**
 * 金額の行の区分（一般会計）。
 * - expenditure: 歳出（目的別。議会費・総務費・民生費…の「款」ごと）
 * - revenue: 歳入（県税・地方交付税・国庫支出金・県債…）
 */
export const BUDGET_LINE_SECTIONS = ["expenditure", "revenue"] as const;
export type BudgetLineSection = (typeof BUDGET_LINE_SECTIONS)[number];

/**
 * 主な事業の区分。県の資料の「◎新規事業・○拡充事業・・継続事業」の印に合わせる。
 */
export const BUDGET_PROJECT_KINDS = ["new", "expanded", "continuing"] as const;
export type BudgetProjectKind = (typeof BUDGET_PROJECT_KINDS)[number];

/** 公開の状態。年度を足すと下書きで入り、管理者が数字を出典と見比べてから公開する。 */
export const BUDGET_PUBLISH_STATUSES = ["draft", "published"] as const;
export type BudgetPublishStatus = (typeof BUDGET_PUBLISH_STATUSES)[number];

/** 年度（西暦）の範囲。URL（`/budgets/2026`）に使う。 */
export const MIN_FISCAL_YEAR = 2019;
export const MAX_FISCAL_YEAR = 2100;

/** 金額の上限（千円）。県の一般会計は1兆円（10億千円）ほど。けたの打ち間違いを弾く。 */
export const MAX_AMOUNT_THOUSAND_YEN = 100_000_000_000;

/** 行の数の上限。歳出の款は15ほど、歳入は16ほど。 */
export const MAX_BUDGET_LINES_PER_SECTION = 30;
export const MAX_BUDGET_PROJECTS = 30;
export const MAX_BUDGET_SOURCES = 8;

/** 文字の長さの上限。 */
export const BUDGET_TEXT_LIMITS = {
  lineName: 40,
  projectName: 80,
  /** 主な事業の「ひとことの説明」。自分のことばで短く書く（県の文を写さない）。 */
  projectDescription: 120,
  sourceTitle: 120,
  note: 300,
} as const;
