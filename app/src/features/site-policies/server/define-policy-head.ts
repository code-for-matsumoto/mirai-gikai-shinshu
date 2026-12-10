import { defineHead } from "void";
import { SITE_NAME } from "#src/lib/site.ts";
import type { PolicyDocument } from "../shared/types/policy-document.ts";

/** 規約・方針のページの head（タイトルと説明）を、文面のデータから作る。 */
export function definePolicyHead(document: PolicyDocument) {
  return defineHead(() => {
    return {
      title: document.title,
      meta: [
        { name: "description", content: document.description },
        {
          property: "og:title",
          content: `${document.title} | ${SITE_NAME}`,
        },
        { property: "og:description", content: document.description },
      ],
    };
  });
}
