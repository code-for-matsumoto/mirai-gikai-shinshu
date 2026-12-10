import { defineHandler } from "void";
import { z } from "zod";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import FetchAssemblySite from "../../../workflows/fetch-assembly-site.ts";

const bodySchema = z.object({
  // 省略すると、定期実行と同じく開会中と閉会直後の会期を読む。
  // 指定すると、その会期だけを読む（過去の会期を1回だけ取り込むとき）。
  terms: z
    .array(
      z.object({
        kind: z.enum(["regular", "extraordinary"]),
        year: z.number().int().min(1989).max(9999),
        month: z.number().int().min(1).max(12),
      })
    )
    .min(1)
    .max(4)
    .optional(),
});

/**
 * 県議会サイトの取り込みを、管理者が手で起動する。
 * 取り込みは Workflow で進むので、ここは起動した ID を返すだけ。
 */
export const POST = defineHandler.withValidator({ body: bodySchema })(
  async (c, { body }) => {
    requireAdmin(c, { whenSignedOut: "401" });
    const instance = await FetchAssemblySite.create({
      params: { trigger: "admin", terms: body.terms },
    });
    return { id: instance.id };
  }
);
