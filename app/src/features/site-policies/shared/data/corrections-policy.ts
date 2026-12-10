import { ISSUES_URL, SITE_NAME } from "#src/lib/site.ts";
import type { PolicyDocument } from "../types/policy-document.ts";

/** 訂正の一覧の節。ページでは、方針の節より前に出す。 */
export const CORRECTION_LIST_SECTION = {
  id: "list",
  heading: "これまでの訂正",
} as const;

/*
 * 訂正の履歴のページの文面（訂正の方針）。訂正の記録そのものは DB（corrections の表）に置き、管理画面の議案の画面から足す。
 * 運営者が確かめてから正式なものにする。
 */
export const CORRECTIONS_POLICY: PolicyDocument = {
  path: "/corrections",
  title: "訂正の履歴",
  description: `${SITE_NAME}の解説を訂正した記録と、訂正の方針。`,
  summary: "解説を直した記録と、直し方",
  lead: [
    {
      type: "paragraph",
      text: "このサイトの解説に誤りがあり、直したときの記録です。直したあとも、記録は消さずに残します。",
    },
  ],
  sections: [
    {
      id: "scope",
      heading: "訂正の履歴に残すもの",
      blocks: [
        {
          type: "paragraph",
          text: "次のような直しをしたときに、このページに残します。",
        },
        {
          type: "list",
          items: [
            "事実の誤り（議案の内容、数字、日付、審議の結果など）を直したとき",
            "出典の資料を取り違えていたのを直したとき",
            "中立でない書き方だという指摘を受けて、書き方を改めたとき",
          ],
        },
        {
          type: "paragraph",
          text: "誤字や表記のゆれ、リンク切れの修正、意味の変わらない言いかえは、このページには残しません。",
        },
      ],
    },
    {
      id: "how",
      heading: "直し方",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "誤りの知らせを受けたら、出典の資料で確かめます。",
            "誤りだとわかったら、できるだけ早く解説を直します。",
            "直した解説のページに、直した日と、何をどう直したかを書きます。",
            "このページに、直した日、ページ、直した内容、理由を残します。",
          ],
        },
      ],
    },
    {
      id: "keep",
      heading: "記録の残し方",
      blocks: [
        {
          type: "list",
          items: [
            "訂正の記録は、消したり書き換えたりしません。同じ箇所をもう一度直したときは、新しい記録として足します。",
            "解説のページを消したときも、このページの記録は残します。",
          ],
        },
      ],
    },
    {
      id: "report",
      heading: "誤りを知らせるには",
      blocks: [
        {
          type: "paragraph",
          text: [
            "解説の誤りに気づいたときは、議案のページの下にある「誤りを知らせる」から知らせてください。名前や連絡先は要らず、書いた文章は公開しません（",
            { text: "プライバシーポリシー", href: "/privacy" },
            "）。返事がほしいときは、GitHub の",
            { text: "Issue", href: ISSUES_URL },
            "でも受け付けています。Issue に書いた内容はだれでも読めるので、個人情報を書かないでください。解説の作り方は",
            { text: "編集方針", href: "/editorial-policy" },
            "に書いています。",
          ],
        },
      ],
    },
  ],
};
