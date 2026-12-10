import type {
  CommitteeKind,
  CommitteeRole,
  RosterSnapshotStatus,
} from "../types/roster-values.ts";

/** 委員会の種別の表示名。 */
export const COMMITTEE_KIND_LABELS: Record<CommitteeKind, string> = {
  standing: "常任委員会",
  steering: "議会運営委員会",
  special: "特別委員会",
};

/** 委員会での役職の表示名。 */
export const COMMITTEE_ROLE_LABELS: Record<CommitteeRole, string> = {
  chair: "委員長",
  vice_chair: "副委員長",
  member: "委員",
};

/** 名簿の版の状態の表示名（管理画面）。 */
export const ROSTER_SNAPSHOT_STATUS_LABELS: Record<
  RosterSnapshotStatus,
  string
> = {
  draft: "下書き",
  published: "公開",
  discarded: "公開しない",
};

/** 氏名（「青木 崇」）。姓と名を分けられない名前は、そのまま。 */
export function formatMemberName(member: {
  familyName: string;
  givenName: string | null;
}): string {
  return member.givenName
    ? `${member.familyName} ${member.givenName}`
    : member.familyName;
}

/** ふりがな（「あおき たかし」）。 */
export function formatMemberKana(member: {
  familyNameKana: string;
  givenNameKana: string | null;
}): string {
  return member.givenNameKana
    ? `${member.familyNameKana} ${member.givenNameKana}`
    : member.familyNameKana;
}
