import { defineScheduled } from "void";
import FetchAssemblySite from "../workflows/fetch-assembly-site.ts";

/**
 * 会派・議員・委員会の名簿の取り込みを、1日1回起動する（日本時間の 12:10）。
 * 名簿は議案ほど変わらないので、読むのは4ページ（議員の紹介と3つの名簿）だけ。
 * 議案の取り込み（7:00 と 17:00）と重ならない時刻にする。
 * 名簿が変わっていれば下書きの版ができ、管理者が「名簿」の画面で確かめて公開する。
 */
export const cron = "10 3 * * *";

export default defineScheduled(async (_controller, env) => {
  await FetchAssemblySite.create(env.WORKFLOW_FETCH_ASSEMBLY_SITE, {
    params: { trigger: "cron", target: "roster" },
  });
});
