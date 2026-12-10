import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { idSelectionSchema } from "#src/features/admin/shared/utils/id-selection.ts";
import { findAssemblySessions } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { recordAuditLogs } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  applyPetitionChangeCandidates,
  dismissPetitionChangeCandidates,
  findPendingPetitionCandidatesForAdmin,
} from "#src/features/petitions/server/repositories/petition-change-candidate-repository.ts";
import {
  findPetitionPathSources,
  findPetitionsForAdmin,
  publishDraftPetitionsInSession,
  publishPetitions,
} from "#src/features/petitions/server/repositories/petition-repository.ts";
import {
  petitionListQuerySchema,
  petitionPublishFormSchema,
  toPetitionListQuery,
} from "#src/features/petitions/shared/utils/petition-admin-forms.ts";
import { petitionPublishAuditEntries } from "#src/features/petitions/shared/utils/petition-audit-entries.ts";
import { toPetitionCandidateView } from "#src/features/petitions/shared/utils/petition-candidates.ts";
import { formatPetitionNumber } from "#src/features/petitions/shared/utils/petition-number.ts";
import { getPublicPathsForPetitions } from "#src/features/petitions/shared/utils/public-petition-paths.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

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
  const filter = petitionListQuerySchema.parse(c.req.query());
  const [shell, sessions, petitions, candidates] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAssemblySessions(db),
    findPetitionsForAdmin(db, {
      sessionId: filter.session,
      publishStatus: filter.status,
      kind: filter.kind,
    }),
    findPendingPetitionCandidatesForAdmin(db, { sessionId: filter.session }),
  ]);
  const sessionsById = new Map(
    sessions.map((session) => [session.id, session])
  );
  const pendingPetitionIds = new Set(
    candidates.map((candidate) => candidate.petition.id)
  );
  const selectedSession =
    filter.session === undefined ? undefined : sessionsById.get(filter.session);
  // 「この会期の下書きを全部公開」の件数（区分で絞っていても、会期の下書き全部を数える）。
  const sessionDrafts = selectedSession
    ? (
        await findPetitionsForAdmin(db, {
          sessionId: selectedSession.id,
          publishStatus: "draft",
        })
      ).length
    : 0;
  return {
    shell,
    filter: toPetitionListQuery(filter),
    sessions: sessions.map((session) => ({
      id: session.id,
      name: formatAssemblySessionName(session),
    })),
    selectedSession: selectedSession
      ? {
          id: selectedSession.id,
          name: formatAssemblySessionName(selectedSession),
          drafts: sessionDrafts,
        }
      : null,
    items: petitions.map((petition) => {
      const session = sessionsById.get(petition.sessionId);
      return {
        id: petition.id,
        numberLabel: formatPetitionNumber(petition),
        title: petition.title,
        titleSetManually: petition.titleSetManually,
        result: petition.result,
        publishStatus: petition.publishStatus,
        sessionName: session ? formatAssemblySessionName(session) : "",
        hasPendingCandidate: pendingPetitionIds.has(petition.id),
      };
    }),
    candidates: candidates.map((candidate) => ({
      ...toPetitionCandidateView(candidate),
      sessionName: formatAssemblySessionName(candidate.session),
    })),
  };
});

const candidateIdsSchema = idSelectionSchema("候補を選んでください");

/** 操作のあとも、一覧の絞り込みを残す。 */
function currentFilter(c: { req: { query: () => Record<string, string> } }) {
  return toPetitionListQuery(petitionListQuerySchema.parse(c.req.query()));
}

export const actions = {
  // まとめて公開する（チェックしたもの、または会期の下書き全部）。
  publish: defineHandler.withValidator({ body: petitionPublishFormSchema })(
    async (c, { body }) => {
      const admin = requireAdmin(c);
      const changed =
        body.scope === "session"
          ? await publishDraftPetitionsInSession(db, body.sessionId)
          : await publishPetitions(db, body.ids);
      // 公開したものごとに記録する（すでに公開していたものは含まない）。
      await recordAuditLogs(
        db,
        petitionPublishAuditEntries(admin, changed, "petition_published")
      );
      await purgePetitionPages(changed.map((petition) => petition.id));
      return redirectWithNotice(
        c,
        "/admin/petitions",
        { kind: "petitions_published", count: changed.length },
        currentFilter(c)
      );
    }
  ),

  // 変更の候補を反映する（1件、または表示している候補の全部）。
  applyCandidates: defineHandler.withValidator({ body: candidateIdsSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const result = await applyPetitionChangeCandidates(db, body.ids);
      await purgePetitionPages(result.appliedPetitionIds);
      return redirectWithNotice(
        c,
        "/admin/petitions",
        {
          kind: "petition_applied",
          count: result.applied,
          stale: result.stale,
          invalid: result.invalid,
          skipped: result.skipped,
        },
        currentFilter(c)
      );
    }
  ),

  // 変更の候補を「反映しない」にする。
  dismissCandidates: defineHandler.withValidator({ body: candidateIdsSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const count = await dismissPetitionChangeCandidates(db, body.ids);
      return redirectWithNotice(
        c,
        "/admin/petitions",
        { kind: "petition_dismissed", count },
        currentFilter(c)
      );
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "請願・陳情 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
