import { defineHead } from "void";
import { SITE_NAME } from "#src/lib/site.ts";

// 内容はコードに書いてあり、デプロイのたびに新しくなる。長めに持つ。
export const revalidate = 3600;

const description = `${SITE_NAME}の運営主体と位置づけ、ソースコードの公開先について。`;

export const head = defineHead(() => {
  return {
    title: "このサイトについて",
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `このサイトについて | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
