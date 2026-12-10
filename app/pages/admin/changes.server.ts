import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { singleIdSchema } from "#src/features/admin/shared/utils/id-selection.ts";
import {
  findPendingCandidatesForAdmin,
  findRecentlyDismissedCandidatesForAdmin,
  restoreDismissedCandidate,
} from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { decideChangeCandidates } from "#src/features/assembly-site/server/services/decide-change-candidates.ts";
import { candidateDecisionFormSchema } from "#src/features/assembly-site/shared/utils/candidate-decision-form.ts";
import {
  groupCandidatesBySession,
  toCandidateView,
} from "#src/features/assembly-site/shared/utils/candidate-groups.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { findBillPathSources } from "#src/features/bills/server/repositories/bill-repository.ts";
import { getPublicPathsForBills } from "#src/features/bills/shared/utils/public-bill-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, pending, dismissed] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findPendingCandidatesForAdmin(db),
    findRecentlyDismissedCandidatesForAdmin(db),
  ]);
  return {
    shell,
    groups: groupCandidatesBySession(pending),
    dismissed: dismissed.map((candidate) => ({
      ...toCandidateView(candidate),
      sessionName: groupCandidatesBySession([candidate])[0].sessionName,
    })),
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 反映する・反映しない（会期ごとのフォームの、押したボタンで分ける）。
  decide: defineHandler.withValidator({ body: candidateDecisionFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const outcome = await decideChangeCandidates(db, body);
      if (outcome.changedBillIds.length > 0) {
        const sources = await findBillPathSources(db, outcome.changedBillIds);
        await purgeCache({ paths: getPublicPathsForBills(sources) });
      }
      return redirectWithNotice(c, "/admin/changes", outcome.notice);
    }
  ),

  // 「反映しない」を取り消す。
  restore: defineHandler.withValidator({ body: singleIdSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const result = await restoreDismissedCandidate(db, body.id);
      return redirectWithNotice(c, "/admin/changes", {
        kind:
          result === "forgotten"
            ? "restored_forgotten"
            : result === "restored"
              ? "restored"
              : "not_found",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "変更の候補 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
