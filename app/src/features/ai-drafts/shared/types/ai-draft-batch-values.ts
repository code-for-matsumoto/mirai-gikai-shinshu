/**
 * 会期の議案の解説の下書きを、AI にまとめて作らせる実行（まとめての実行）の値。
 * DB の CHECK 制約（db/schema/ai-drafts.ts）と TypeScript の型の両方を、ここの配列から作る。
 */

/**
 * まとめての実行の状態。
 * - running: Workflow が議案を1件ずつ処理している（貼った資料の本文を DB に置いている）
 * - succeeded: 対象の議案を最後まで処理した（議案ごとの失敗はあってもよい）
 * - failed: まとめての実行そのものが失敗した（起動できない・設定がない・途中で止まった）
 * - stopped: 管理者が止めた、または費用の目安が上限に達したので、残りを作らずに終えた
 */
export const AI_DRAFT_BATCH_STATUSES = [
  "running",
  "succeeded",
  "failed",
  "stopped",
] as const;
export type AiDraftBatchStatus = (typeof AI_DRAFT_BATCH_STATUSES)[number];

/** 止めた理由。requested は管理者が「止める」を押した、cost_limit は費用の目安の上限。 */
export const AI_DRAFT_BATCH_STOP_REASONS = ["requested", "cost_limit"] as const;
export type AiDraftBatchStopReason =
  (typeof AI_DRAFT_BATCH_STOP_REASONS)[number];

/**
 * まとめての実行の、議案1件ごとの状態。
 * - pending: まだ作っていない（止めた・失敗したまとめての実行では「作らなかった」）
 * - running: 作っている
 * - succeeded: 下書き（候補）ができた
 * - failed: 作れなかった（理由は、議案ごとの実行の記録 ai_draft_runs にある）
 * - skipped: ほかで同じ議案の下書きを作っている最中だったので、飛ばした
 */
export const AI_DRAFT_BATCH_ITEM_STATUSES = [
  "pending",
  "running",
  "succeeded",
  "failed",
  "skipped",
] as const;
export type AiDraftBatchItemStatus =
  (typeof AI_DRAFT_BATCH_ITEM_STATUSES)[number];

/**
 * できた下書きが、貼った資料（出典1から）に結びつくか。管理者が確かめる順を決めるため。
 * - found: 資料を示した記述があり、その抜き出しが資料の中に見つかった
 * - cited_not_found: 資料を示した記述はあるが、抜き出しが資料の中に見つからなかった
 * - none: 資料を示した記述がない（議案の情報（出典0）だけで書いた）
 */
export const AI_DRAFT_MATERIAL_COVERAGES = [
  "found",
  "cited_not_found",
  "none",
] as const;
export type AiDraftMaterialCoverage =
  (typeof AI_DRAFT_MATERIAL_COVERAGES)[number];

/**
 * 貼れる資料の数。定例会ごとの資料（条例案の概要・補正予算案のポイント・知事議案説明要旨）に、
 * 追加の資料を少し足せる数。
 */
export const MAX_AI_DRAFT_BATCH_SOURCES = 6;
/** 資料1件の本文の長さ（文字）。知事議案説明要旨（9,000字ほど）が余裕をもって入る長さ。 */
export const MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH = 30_000;
/**
 * 資料の本文の合計の長さ（文字）。1つの会期の資料は合わせて15,000〜20,000字ほど。
 * 議案ごとに毎回送るので、プロンプトキャッシュが効かないときの費用が大きくならないように。
 */
export const MAX_AI_DRAFT_BATCH_TOTAL_SOURCE_TEXT_LENGTH = 60_000;

/**
 * 1回のまとめての実行で作る議案の数の上限。1つの会期の議案は50件ほどあるので、2回に分ける。
 *
 * Workers Free では、1回の呼び出し（invocation）の外への fetch が50回まで。Workflow の
 * インスタンス全体で数えるのか、ステップごとに数えるのかが、Cloudflare のドキュメント
 * （Workflows の limits）からは読み取れなかったので、インスタンス全体で数えても超えないように、
 * 1件に1回だけ呼び（SDK の中でもやり直さない）、40件までにした。
 */
export const MAX_AI_DRAFT_BATCH_BILLS = 40;

/** まとめての実行の、費用の目安の上限（100万分の1ドル）。達したら、残りを作らずに止める。 */
export const AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD = 5_000_000;

/**
 * 1件あたりの費用の目安（100万分の1ドル）。最近の実行の記録がないときに使う。
 * AI の評価（10件で $0.56、1件 $0.03〜0.07。2026-12-11）に、会期の資料（2万字ほど）を
 * 毎回読む分を足した見積もり。
 */
export const AI_DRAFT_BATCH_FALLBACK_COST_PER_BILL_MICRO_USD = 80_000;

/** 1件あたりの費用の目安を、最近の何件の実行から計るか。 */
export const AI_DRAFT_COST_SAMPLE_RUNS = 20;
