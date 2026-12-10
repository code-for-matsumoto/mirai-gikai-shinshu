import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { idSelectionSchema } from "#src/features/admin/shared/utils/id-selection.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLogs } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  applyPetitionChangeCandidates,
  dismissPetitionChangeCandidates,
  findPendingPetitionCandidatesForAdmin,
} from "#src/features/petitions/server/repositories/petition-change-candidate-repository.ts";
import {
  findPetitionForAdmin,
  findPetitionPathSources,
  updatePetitionForAdmin,
  updatePetitionPublishStatus,
} from "#src/features/petitions/server/repositories/petition-repository.ts";
import {
  petitionEditFormSchema,
  petitionSinglePublishFormSchema,
  toPetitionEditValues,
} from "#src/features/petitions/shared/utils/petition-admin-forms.ts";
import { petitionPublishAuditEntries } from "#src/features/petitions/shared/utils/petition-audit-entries.ts";
import { toPetitionCandidateView } from "#src/features/petitions/shared/utils/petition-candidates.ts";
import { formatPetitionNumber } from "#src/features/petitions/shared/utils/petition-number.ts";
import {
  getPublicPathsForPetitions,
  getPublicPetitionPath,
} from "#src/features/petitions/shared/utils/public-petition-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function petitionIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/petitions/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

async function findCurrent(c: { req: { param: () => unknown } }) {
  const petitionId = petitionIdOf(c);
  return petitionId === null ? null : findPetitionForAdmin(db, petitionId);
}

/** 公開ページのキャッシュを消す（会期のページ・請願・陳情の一覧・1件のページ）。 */
async function purgePetitionPages(petitionIds: number[]): Promise<void> {
  if (petitionIds.length === 0) {
    return;
  }
  const sources = await findPetitionPathSources(db, petitionIds);
  await purgeCache({ paths: getPublicPathsForPetitions(sources) });
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const detail = await findCurrent(c);
  if (!detail) {
    return c.notFound();
  }
  const { petition, session } = detail;
  const [shell, candidates] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findPendingPetitionCandidatesForAdmin(db, { petitionId: petition.id }),
  ]);
  return {
    shell,
    petition: {
      id: petition.id,
      kind: petition.kind,
      numberLabel: formatPetitionNumber(petition),
      title: petition.title,
      titleSetManually: petition.titleSetManually,
      committeeName: petition.committeeName,
      result: petition.result,
      decidedOn: petition.decidedOn,
      sourceUrl: petition.sourceUrl,
      publishStatus: petition.publishStatus,
      updatedAt: petition.updatedAt,
    },
    session: { id: session.id, name: formatAssemblySessionName(session) },
    // 公開しているときだけ、公開ページへのリンクを出す。
    publicPath:
      petition.publishStatus === "published"
        ? getPublicPetitionPath({ petition, session })
        : null,
    candidate: candidates[0] ? toPetitionCandidateView(candidates[0]) : null,
    now: new Date().toISOString(),
  };
});

const candidateIdsSchema = idSelectionSchema("候補を選んでください");

export const actions = {
  // 項目を保存する。件名を変えたら、以後の取り込みで県議会の件名に戻さない。
  save: defineHandler.withValidator({ body: petitionEditFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const detail = await findCurrent(c);
      if (!detail) {
        return c.notFound();
      }
      await updatePetitionForAdmin(
        db,
        detail.petition.id,
        toPetitionEditValues(detail.petition, body)
      );
      if (detail.petition.publishStatus === "published") {
        await purgePetitionPages([detail.petition.id]);
      }
      return redirectWithNotice(c, `/admin/petitions/${detail.petition.id}`, {
        kind: "petition_saved",
      });
    }
  ),

  // 公開する。確かめる項目（1・3・5・6）のすべてにチェックしていること。
  publish: defineHandler.withValidator({
    body: petitionSinglePublishFormSchema,
  })(async (c) => {
    const admin = requireAdmin(c);
    const detail = await findCurrent(c);
    if (!detail) {
      return c.notFound();
    }
    await updatePetitionPublishStatus(db, detail.petition.id, "published");
    // 実際に公開の状態が変わったときだけ記録する。
    if (detail.petition.publishStatus === "draft") {
      await recordAuditLogs(
        db,
        petitionPublishAuditEntries(
          admin,
          [detail.petition],
          "petition_published"
        )
      );
    }
    await purgePetitionPages([detail.petition.id]);
    return redirectWithNotice(c, `/admin/petitions/${detail.petition.id}`, {
      kind: "petitions_published",
      count: detail.petition.publishStatus === "draft" ? 1 : 0,
    });
  }),

  // 非公開（下書き）に戻す。公開ページから外れる。
  unpublish: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const detail = await findCurrent(c);
    if (!detail) {
      return c.notFound();
    }
    await updatePetitionPublishStatus(db, detail.petition.id, "draft");
    if (detail.petition.publishStatus === "published") {
      await recordAuditLogs(
        db,
        petitionPublishAuditEntries(
          admin,
          [detail.petition],
          "petition_unpublished"
        )
      );
    }
    await purgePetitionPages([detail.petition.id]);
    return redirectWithNotice(c, `/admin/petitions/${detail.petition.id}`, {
      kind: "petition_unpublished",
    });
  }),

  // この請願・陳情の変更の候補を反映する。
  applyCandidates: defineHandler.withValidator({ body: candidateIdsSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const result = await applyPetitionChangeCandidates(db, body.ids);
      await purgePetitionPages(result.appliedPetitionIds);
      return redirectWithNotice(
        c,
        `/admin/petitions/${petitionIdOf(c) ?? ""}`,
        {
          kind: "petition_applied",
          count: result.applied,
          stale: result.stale,
          invalid: result.invalid,
          skipped: result.skipped,
        }
      );
    }
  ),

  // この請願・陳情の変更の候補を「反映しない」にする。
  dismissCandidates: defineHandler.withValidator({ body: candidateIdsSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const count = await dismissPetitionChangeCandidates(db, body.ids);
      return redirectWithNotice(
        c,
        `/admin/petitions/${petitionIdOf(c) ?? ""}`,
        {
          kind: "petition_dismissed",
          count,
        }
      );
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "請願・陳情の編集 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
