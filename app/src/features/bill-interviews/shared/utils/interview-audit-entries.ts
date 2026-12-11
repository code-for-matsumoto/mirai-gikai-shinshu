import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";

/*
 * AI インタビューの操作の記録（audit_logs）。対象の名前は、議案と番号と日時だけにする
 * （対話・要約の本文、聞きたいこと・質問の柱は入れない）。
 */

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** DB の時刻（UTC）を、日本時間の「2026-12-11 14:30」にする。 */
export function formatJapanMinute(isoUtc: string): string {
  const time = Date.parse(isoUtc);
  return Number.isNaN(time)
    ? isoUtc
    : new Date(time + JST_OFFSET_MS)
        .toISOString()
        .replace(/:\d{2}\.\d{3}Z$/, "")
        .replace("T", " ");
}

/** インタビューを開いた・閉じた。対象の名前は議案（「第1号 …条例案」）。 */
export function interviewAuditEntry(
  actor: AuditLogActor,
  interview: { id: number; billLabel: string },
  action: "interview_opened" | "interview_closed"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "interview",
      id: interview.id,
      label: `${interview.billLabel} の AI インタビュー`,
    },
  };
}

/** 回答を含める・含めない・消した。対象の名前は、議案と回答の番号と受け付けた日時だけ。 */
export function interviewResponseAuditEntry(
  actor: AuditLogActor,
  response: { id: number; billLabel: string; submittedAt: string },
  action:
    | "interview_response_included"
    | "interview_response_excluded"
    | "interview_response_deleted"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "interview_response",
      id: response.id,
      label: `${response.billLabel} の AI インタビューの回答 #${response.id}（${formatJapanMinute(response.submittedAt)} に受け付け）`,
    },
  };
}

/** サイト全体の受け付けを止めた・再開した。 */
export function interviewIntakeAuditEntry(
  actor: AuditLogActor,
  accepting: boolean
): AuditLogEntry {
  return {
    actor,
    action: accepting ? "interview_intake_resumed" : "interview_intake_stopped",
    target: {
      type: "interview_intake",
      id: "site",
      label: "AI インタビューの受け付け（サイト全体）",
    },
  };
}

/**
 * 集計レポートを AI に作らせた（起動）・公開した・公開しているものを更新した・非公開にした。
 * 対象はインタビュー、名前は議案だけ（レポートと回答の本文は残さない）。
 */
export function interviewReportAuditEntry(
  actor: AuditLogActor,
  interview: { id: number; billLabel: string },
  action:
    | "interview_report_started"
    | "interview_report_published"
    | "interview_report_updated"
    | "interview_report_unpublished"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "interview",
      id: interview.id,
      label: `${interview.billLabel} の AI インタビューのレポート`,
    },
  };
}
