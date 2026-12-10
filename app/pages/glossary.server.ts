import { defineHead } from "void";
import { SITE_NAME } from "#src/lib/site.ts";

// 用語のデータはコードに書いてあり、デプロイのたびに新しくなる。長めに持つ。
export const revalidate = 3600;

const title = "議会の用語集";
const description =
  "「付託」「継続審査」「専決処分」など、長野県議会の議案や審議に出てくる言葉の解説と、県議会のしくみの入門。";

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
