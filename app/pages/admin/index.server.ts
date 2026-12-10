import { defineHandler, defineHead, type InferProps } from "void";
import { revalidate as purgeCache } from "void/isr";
import { z } from "zod";
import { requireAdmin } from "../../src/features/auth/server/require-admin";
import {
  createSmokeCheck,
  findRecentSmokeChecks,
} from "../../src/features/smoke-check/server/smoke-check-repository";
import SmokeCheckWorkflow from "../../workflows/smoke-check";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

const noteSchema = z.object({
  note: z.string().trim().min(1).max(200),
});

export const loader = defineHandler(async (c) => {
  const user = requireAdmin(c);
  return {
    adminName: user.name,
    smokeChecks: await findRecentSmokeChecks(),
  };
});

export const actions = {
  // DB に書いて、公開ページのキャッシュを消す。
  record: defineHandler.withValidator({ body: noteSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      await createSmokeCheck({ source: "admin", note: body.note });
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
    title: "管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
