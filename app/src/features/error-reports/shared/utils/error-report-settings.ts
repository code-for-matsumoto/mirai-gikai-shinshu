/*
 * 誤りの報告の決まり。数を変えるときは、プライバシーポリシー
 * （site-policies/shared/data/privacy-policy.ts）と AGENTS.md の書き方も合わせる。
 */

/** 報告の本文の長さの上限（文字）。 */
export const MAX_REPORT_BODY_LENGTH = 2000;

/** 報告されたページのパスの長さの上限（文字）。 */
export const MAX_REPORT_PAGE_PATH_LENGTH = 300;

/** 管理者のメモの長さの上限（文字）。 */
export const MAX_REPORT_NOTE_LENGTH = 1000;

/** 送られてくる本文（JSON）の大きさの上限（バイト）。本文の上限に、余裕を足したもの。 */
export const MAX_REPORT_REQUEST_BYTES = 16 * 1024;

/**
 * 連投を防ぐための、サイト全体の受け付けの上限。IP アドレスなど、送った人を
 * 見分ける情報は使わない（持たない）ので、だれが送ったかに関係なく数える。
 * 数えるのは、error_reports に保存した報告そのもの（ほかに数えるための記録は作らない）。
 */
export const REPORT_BURST_WINDOW_MINUTES = 10;
export const REPORT_BURST_LIMIT = 10;
export const REPORT_DAILY_LIMIT = 100;

/** 同じページへの同じ本文は、この時間のうちは2件目を保存しない（二度押し・連投）。 */
export const REPORT_DUPLICATE_WINDOW_HOURS = 24;

/** 対応済みにしてから、報告を消すまでの日数。 */
export const RESOLVED_REPORT_RETENTION_DAYS = 90;

/** 1回の片づけで消す報告の上限。 */
export const REPORT_PRUNE_LIMIT = 1000;
