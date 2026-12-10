import type { AdminNotice } from "#src/features/admin/shared/utils/admin-notice.ts";
import type { Database } from "#src/lib/database.ts";
import type { CandidateDecision } from "../../shared/utils/candidate-decision-form.ts";
import {
  applyChangeCandidates,
  dismissChangeCandidates,
  findPendingCandidateIdsBySession,
} from "../repositories/change-candidate-repository.ts";

export type DecisionOutcome = {
  notice: AdminNotice;
  /** 書き換えた議案（公開ページのキャッシュを消すのに使う）。 */
  changedBillIds: number[];
};

/**
 * 管理者の判断（反映する・反映しない）を、候補と議案に書く。
 * 「この会期の候補を全部反映」は、その時点の判断待ちの候補をすべて反映する。
 */
export async function decideChangeCandidates(
  db: Database,
  decision: CandidateDecision
): Promise<DecisionOutcome> {
  const ids =
    decision.scope === "session"
      ? await findPendingCandidateIdsBySession(db, decision.sessionId)
      : decision.ids;

  if (decision.action === "dismiss") {
    const count = await dismissChangeCandidates(db, ids);
    return {
      notice: {
        kind: "dismissed",
        count,
        skipped: ids.length - count,
      },
      changedBillIds: [],
    };
  }

  const result = await applyChangeCandidates(db, ids);
  return {
    notice: {
      kind: "applied",
      count: result.applied,
      stale: result.stale,
      invalid: result.invalid,
      skipped: result.skipped,
    },
    changedBillIds: result.appliedBillIds,
  };
}
