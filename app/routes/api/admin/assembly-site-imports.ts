import { HTTPException } from "hono/http-exception";
import { defineHandler } from "void";
import { db } from "void/db";
import { z } from "zod";
import { startAssemblySiteImport } from "#src/features/assembly-site/server/services/import-runs.ts";
import { IMPORT_RUN_TARGETS } from "#src/features/assembly-site/shared/types/import-run-values.ts";
import { sessionTermSchema } from "#src/features/assembly-site/shared/utils/import-terms-form.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import FetchAssemblySite from "../../../workflows/fetch-assembly-site.ts";

const bodySchema = z.object({
  // 何を読むか。省略すると会期と議案（bills）。roster は会派・議員・委員会の名簿。
  target: z.enum(IMPORT_RUN_TARGETS).optional(),
  // target が bills のときだけ使う。省略すると、定期実行と同じく開会中と閉会直後の会期を読む。
  // 指定すると、その会期だけを読む（過去の会期を1回だけ取り込むとき）。
  terms: z.array(sessionTermSchema).min(1).max(4).optional(),
});

/**
 * 県議会サイトの取り込みを、管理者が手で起動する。
 * 取り込みは Workflow で進むので、ここは起動した ID を返すだけ。
 * 実行中の取り込みがあれば、起動せずに 409 を返す。
 * 管理画面（/admin/imports）からも同じ処理（startAssemblySiteImport）で起動する。
 */
export const POST = defineHandler.withValidator({ body: bodySchema })(
  async (c, { body }) => {
    requireAdmin(c, { whenSignedOut: "401" });
    const started = await startAssemblySiteImport(
      db,
      { terms: body.terms, target: body.target },
      {
        create: async ({ id, target, terms }) => {
          await FetchAssemblySite.create({
            id,
            params: { trigger: "admin", target, terms },
          });
        },
      }
    );
    if (!started.ok) {
      throw new HTTPException(409, {
        message: "取り込みを実行中です。終わってから起動してください",
      });
    }
    return { id: started.workflowInstanceId };
  }
);
