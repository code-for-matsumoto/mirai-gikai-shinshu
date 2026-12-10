import type { Context } from "hono";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { findRecentFetchRecords } from "#src/features/assembly-site/server/repositories/fetch-record-repository.ts";
import {
  findRecentImportRuns,
  findRunningImportRuns,
} from "#src/features/assembly-site/server/repositories/import-run-repository.ts";
import {
  reconcileImportRuns,
  startAssemblySiteImport,
} from "#src/features/assembly-site/server/services/import-runs.ts";
import type { SessionTerm } from "#src/features/assembly-site/shared/types/assembly-site-pages.ts";
import type { ImportRunTarget } from "#src/features/assembly-site/shared/types/import-run-values.ts";
import { activeRunCutoff } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import {
  importTermsFormSchema,
  importYearOptions,
} from "#src/features/assembly-site/shared/utils/import-terms-form.ts";
import {
  toFetchRecordView,
  toImportRunView,
} from "#src/features/assembly-site/shared/utils/import-views.ts";
import { toJapanDate } from "#src/features/assembly-site/shared/utils/select-target-sessions.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import FetchAssemblySite from "../../workflows/fetch-assembly-site.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const now = new Date();
  // 「実行中」のままの記録は、Workflow の状態を確かめて直してから出す。
  await reconcileImportRuns(
    db,
    async (id) => {
      const instance = await FetchAssemblySite.get(id);
      return instance.status();
    },
    now
  );
  const problemsOnly = c.req.query("problems") === "1";
  const [shell, runs, running, records] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findRecentImportRuns(db, 10),
    findRunningImportRuns(db, activeRunCutoff(now)),
    findRecentFetchRecords(db, { limit: 50, problemsOnly }),
  ]);
  return {
    shell,
    runs: runs.map((run) => toImportRunView(run, now)),
    running: running.length > 0,
    records: records.map(toFetchRecordView),
    problemsOnly,
    years: importYearOptions(Number(toJapanDate(now).slice(0, 4))),
    now: now.toISOString(),
  };
});

async function start(
  c: Context,
  input: { target?: ImportRunTarget; terms?: SessionTerm[] }
) {
  const started = await startAssemblySiteImport(db, input, {
    create: async ({ id, target, terms }) => {
      await FetchAssemblySite.create({
        id,
        params: { trigger: "admin", target, terms },
      });
    },
  });
  return redirectWithNotice(c, "/admin/imports", {
    kind: started.ok ? "import_started" : "import_running",
  });
}

export const actions = {
  // 開会中の会期を読む（定期実行と同じ）。
  startCurrent: defineHandler(async (c) => {
    requireAdmin(c);
    return start(c, {});
  }),

  // 会派・議員・委員会の名簿を読む。
  startRoster: defineHandler(async (c) => {
    requireAdmin(c);
    return start(c, { target: "roster" });
  }),

  // 会期を指定して読む。
  startTerms: defineHandler.withValidator({ body: importTermsFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      return start(c, { terms: body.terms });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "取り込み - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
