import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { revalidate as purgeCache } from "void/isr";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  createSmokeCheck,
  findRecentSmokeChecks,
} from "#src/features/smoke-check/server/repositories/smoke-check-repository.ts";
import SmokeCheckWorkflow from "../../workflows/smoke-check.ts";

// 土台（DB・キャッシュ・Workflow）が動くことを確かめるための仮のページ。
// 実データの機能が揃ったら、smoke-check の feature と一緒に消す。

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const noteSchema = z.object({
  note: z.string().trim().min(1).max(200),
});

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const [shell, smokeChecks] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findRecentSmokeChecks(db),
  ]);
  return { shell, smokeChecks };
});

export const actions = {
  // DB に書いて、公開ページのキャッシュを消す。
  record: defineHandler.withValidator({ body: noteSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      await createSmokeCheck(db, { source: "admin", note: body.note });
      await purgeCache({ paths: ["/"] });
    }
  ),

  // Workflow を起動する。結果は Workflow が DB に書く。
  startWorkflow: defineHandler.withValidator({ body: noteSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      await SmokeCheckWorkflow.create({ params: { note: body.note } });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "疎通確認 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
