import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import type { PetitionKind } from "../types/petition-values.ts";
import { formatPetitionNumber } from "./petition-number.ts";

type PetitionForAudit = {
  id: number;
  kind: PetitionKind;
  number: number;
  title: string;
};

/**
 * 操作の記録に残す、請願・陳情を見分けるための文（「陳第806号 ○○を求める陳情」）。
 * 議案と同じく、受理番号と件名にする。請願者・陳情者の名前は持っていないので入らない。
 */
export function formatPetitionAuditLabel(petition: PetitionForAudit): string {
  return `${formatPetitionNumber(petition)} ${petition.title}`;
}

/** 公開・非公開にした請願・陳情ごとの、操作の記録。 */
export function petitionPublishAuditEntries(
  actor: AuditLogActor,
  petitions: PetitionForAudit[],
  action: "petition_published" | "petition_unpublished"
): AuditLogEntry[] {
  return petitions.map((petition) => ({
    actor,
    action,
    target: {
      type: "petition",
      id: petition.id,
      label: formatPetitionAuditLabel(petition),
    },
  }));
}
