import { defineHandler } from "void";
import { z } from "zod";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import FetchAssemblySite from "../../../../workflows/fetch-assembly-site.ts";

/** 手で起動した取り込みの進み具合（Workflow の状態）を返す。 */
export const GET = defineHandler.withValidator({
  params: z.object({ id: z.string().min(1).max(100) }),
})(async (c, { params }) => {
  requireAdmin(c, { whenSignedOut: "401" });
  const instance = await FetchAssemblySite.get(params.id);
  return instance.status();
});
