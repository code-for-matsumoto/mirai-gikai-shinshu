import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadPublishedRoster } from "#src/features/roster/server/services/public-roster-pages.ts";
import { toDistrictViews } from "#src/features/roster/shared/utils/roster-views.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。名簿は変わることが少ないので、古いまま見えてよいのは1時間まで。
// 管理画面で名簿を公開したときは、revalidate({ paths }) で消す。
export const revalidate = 3600;

export const loader = defineHandler(async () => {
  const roster = await loadPublishedRoster(db);
  return roster
    ? { districts: toDistrictViews(roster.content), sources: roster.sources }
    : { districts: null, sources: null };
});

const title = "議員の一覧";
const description =
  "長野県議会の議員の一覧。選挙区から、その選挙区の議員を探せます。県議会のサイトの選挙区別議員名簿をもとにしています。";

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
