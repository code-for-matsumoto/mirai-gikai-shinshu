import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadPublishedRoster } from "#src/features/roster/server/services/public-roster-pages.ts";
import { toCommitteeGroups } from "#src/features/roster/shared/utils/roster-views.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。名簿は変わることが少ないので、古いまま見えてよいのは1時間まで。
// 管理画面で名簿を公開したときは、revalidate({ paths }) で消す。
export const revalidate = 3600;

export const loader = defineHandler(async () => {
  const roster = await loadPublishedRoster(db);
  return roster
    ? { groups: toCommitteeGroups(roster.content), sources: roster.sources }
    : { groups: null, sources: null };
});

const title = "委員会の一覧";
const description =
  "長野県議会の常任委員会・議会運営委員会・特別委員会と、委員長・副委員長・委員の一覧。県議会のサイトの委員会別議員名簿をもとにしています。";

export const head = defineHead(() => {
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
