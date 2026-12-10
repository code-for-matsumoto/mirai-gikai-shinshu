import { defineScheduled } from "void";
import FetchAssemblySite from "../workflows/fetch-assembly-site.ts";

/**
 * 県議会サイトの取り込みを、1日2回起動する（日本時間の 7:00 と 17:00）。
 * 県のサイトの更新は日中なので、朝に前日夕方以降の分、夕方にその日の分を拾う。
 * 対象は、開会中と閉会直後の会期と、一覧に新しく現れた会期だけ。
 */
export const cron = "0 8,22 * * *";

export default defineScheduled(async (_controller, env) => {
  await FetchAssemblySite.create(env.WORKFLOW_FETCH_ASSEMBLY_SITE, {
    params: { trigger: "cron" },
  });
});
