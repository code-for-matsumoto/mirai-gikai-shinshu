/**
 * 操作の記録（audit_logs）の列が取りうる値。
 * DB の CHECK 制約と TypeScript の型の両方を、この配列から作る。
 * 記録する操作を足すときは、ここに足して `pnpm db:generate` でマイグレーションを作り、
 * 表示名を audit-log-labels.ts に足す。
 */

/**
 * 何をしたか。
 * - admin_*: ほかの管理者に対する操作（管理者の画面）
 * - password_changed など: 自分のアカウントの操作（アカウントの画面）
 * - bill_*: 議案の公開の状態の変更
 * - explanation_*: 議案の解説（ふつう／くわしく）の公開・更新・非公開
 * - ai_draft_*: AI に解説の下書きを作らせた（起動）、AI の下書きを解説に取り込んだ
 * - ai_draft_batch_*: 会期の議案の解説の下書きを AI にまとめて作らせた（起動）・止めた
 *   （資料の本文は残さない）
 * - correction_added・preview_*: 議案の訂正の記録、プレビューの URL
 * - roster_*: 名簿の版の公開・「公開しない」
 * - petition_*: 請願・陳情の公開の状態の変更
 * - error_report_*: 読んだ人からの誤りの報告を対応済みにした・未対応に戻した（本文は残さない）
 * - bill_featured・bill_unfeatured: 「注目の議案」の指定と解除（トップに出すかどうか）
 * - theme_*: テーマの追加・編集・削除（議案への付け外しは、議案の保存と同じく残さない）
 * - question_notices_*: 発言通告の版の公開・非公開・「公開しない」（議員の結びつけは残さない）
 * - budget_*: 当初予算の公開・公開しているものの更新・非公開（下書きの保存は残さない）
 * - question_summary_*: 一般質問・代表質問の要約の公開・更新・非公開、AI に下書きを作らせた（起動）、
 *   AI の下書きを要約に取り込んだ（要約と会議録の本文は残さない）
 * - chat_conversation_deleted: AI チャットの会話を管理者が消した（対象はその議案。
 *   残すのは議案と会話の始まった日時だけで、質問と答えの本文は残さない）
 * - interview_opened・interview_closed: AI インタビューを開いた・閉じた（対象はインタビュー）
 * - interview_response_*: AI インタビューの回答をレポートに含める・含めないとした・消した
 *   （残すのは回答の番号と受け付けた日時だけで、対話と要約の本文は残さない）
 * - interview_intake_stopped・interview_intake_resumed: AI インタビューの受け付けを、
 *   サイト全体で止めた・再開した
 * - interview_report_*: AI インタビューの集計レポートを AI に作らせた（起動）・公開・公開しているものの
 *   更新・非公開（対象はインタビュー。レポートと回答の本文は残さない）
 */
export const AUDIT_LOG_ACTIONS = [
  "admin_created",
  "admin_suspended",
  "admin_resumed",
  "admin_two_factor_reset",
  "admin_password_reset",
  "password_changed",
  "two_factor_enabled",
  "two_factor_disabled",
  "backup_codes_regenerated",
  "bill_published",
  "bill_unpublished",
  "explanation_published",
  "explanation_updated",
  "explanation_unpublished",
  "ai_draft_started",
  "ai_draft_imported",
  "ai_draft_batch_started",
  "ai_draft_batch_stopped",
  "correction_added",
  "preview_created",
  "preview_recreated",
  "preview_deleted",
  "roster_published",
  "roster_discarded",
  "petition_published",
  "petition_unpublished",
  "error_report_resolved",
  "error_report_reopened",
  "bill_featured",
  "bill_unfeatured",
  "theme_created",
  "theme_updated",
  "theme_deleted",
  "question_notices_published",
  "question_notices_unpublished",
  "question_notices_discarded",
  "budget_published",
  "budget_updated",
  "budget_unpublished",
  "question_summary_published",
  "question_summary_updated",
  "question_summary_unpublished",
  "question_summary_ai_started",
  "question_summary_ai_imported",
  "chat_conversation_deleted",
  "interview_opened",
  "interview_closed",
  "interview_response_included",
  "interview_response_excluded",
  "interview_response_deleted",
  "interview_intake_stopped",
  "interview_intake_resumed",
  "interview_report_started",
  "interview_report_published",
  "interview_report_updated",
  "interview_report_unpublished",
] as const;
export type AuditLogAction = (typeof AUDIT_LOG_ACTIONS)[number];

/**
 * 何に対してか。解説・AI の下書き・訂正・プレビュー・注目の指定は、その議案（bill）を対象にする。
 * error_report は誤りの報告（error_reports.id）。question_notices は発言通告の版（question_notice_snapshots.id）。
 * budget は当初予算（budgets.id）。
 * question_summary は一般質問・代表質問の要約（question_summaries.id）。
 * ai_draft_batch は、解説の下書きをまとめて作らせた実行（ai_draft_batches.id）。
 * interview は AI インタビュー（bill_interviews.id）、interview_response はその回答
 * （interview_responses.id）、interview_intake はサイト全体の受け付けの設定（id は site）。
 */
export const AUDIT_LOG_TARGET_TYPES = [
  "admin",
  "bill",
  "roster",
  "petition",
  "error_report",
  "theme",
  "question_notices",
  "budget",
  "question_summary",
  "ai_draft_batch",
  "interview",
  "interview_response",
  "interview_intake",
] as const;
export type AuditLogTargetType = (typeof AUDIT_LOG_TARGET_TYPES)[number];
