import { NAGANO_ASSEMBLY_URL, SITE_NAME } from "#src/lib/site.ts";
import type { PolicyDocument } from "../types/policy-document.ts";

/*
 * 免責事項の文面。運営者が確かめてから正式なものにする。
 * 責任の範囲は、運営者が決めていないことなので tentative を付ける。
 */
export const DISCLAIMER: PolicyDocument = {
  path: "/disclaimer",
  title: "免責事項",
  description: `${SITE_NAME}の解説の正しさ、AI の使い方、外部のリンク、サイトの停止について、知っておいてほしいこと。`,
  summary: "解説の正しさと、運営者が負う責任の範囲",
  lead: [
    {
      type: "paragraph",
      text: `「${SITE_NAME}」（以下「このサイト」）の情報を使うときに、知っておいてほしいことです。`,
    },
  ],
  sections: [
    {
      id: "unofficial",
      heading: "公式の情報ではありません",
      blocks: [
        {
          type: "paragraph",
          text: [
            "このサイトは、長野県・長野県議会の公式サイトではありません。議案の正式な内容や審議の結果は、",
            { text: "長野県議会のサイト", href: NAGANO_ASSEMBLY_URL },
            "など、県と県議会が公開している資料で確かめてください。",
          ],
        },
      ],
    },
    {
      id: "accuracy",
      heading: "解説の正しさ",
      blocks: [
        {
          type: "paragraph",
          text: "解説は、県・県議会の資料をもとに、わかりやすく書き直したものです。運営者は内容が正しくなるよう努めていますが、次のことがあります。",
        },
        {
          type: "list",
          items: [
            "わかりやすくするために、細かい条件や例外を省くことがあります。",
            "誤りが含まれることがあります。",
            "資料が新しくなっても、解説が古いままのことがあります。",
          ],
        },
        {
          type: "paragraph",
          text: "大切な判断をするときは、出典の資料を確かめてください。解説には、出典へのリンクを付けます。",
        },
        {
          type: "paragraph",
          text: [
            "誤りを見つけたときは、知らせてください。直し方は",
            { text: "編集方針", href: "/editorial-policy" },
            "に書いています。直した記録は",
            { text: "訂正の履歴", href: "/corrections" },
            "に残します。",
          ],
        },
      ],
    },
    {
      id: "ai",
      heading: "AI を使って書いた解説と、AI チャットの答え",
      blocks: [
        {
          type: "paragraph",
          text: "解説の下書きには AI を使います。公開する前に、運営者が出典と照らし合わせて確かめますが、AI による誤りが残ることがあります。",
        },
        {
          type: "paragraph",
          text: "議案のページの AI チャットでは、AI が、その議案のこのサイトの解説をもとに、その場で答えます。この答えは、公開する前に運営者が確かめたものではありません。解説にないことを書いたり、数字や日付をまちがえたりすることがあります。答えに付いた出典の番号から資料を開き、確かめてください。",
        },
        {
          type: "paragraph",
          text: "AI チャットの答えは、このサイトの解説や、運営者の意見ではありません。AI チャットは、議案への賛否や、議員・会派・政党・知事への評価をしません。",
        },
      ],
    },
    {
      id: "links",
      heading: "外部のサイトへのリンク",
      blocks: [
        {
          type: "paragraph",
          text: "このサイトには、県・県議会のサイトなど、外部のサイトへのリンクがあります。リンク先の内容は、それぞれのサイトを運営する人が責任を持つものです。リンク先のページが移ったり、なくなったりすることもあります。",
        },
      ],
    },
    {
      id: "availability",
      heading: "サイトの停止",
      blocks: [
        {
          type: "paragraph",
          text: "運営者は、サイトを止めずに動かすよう努めますが、点検や不具合、サイトを動かすサービスの障害などで、見られなくなることがあります。",
        },
      ],
    },
    {
      id: "liability",
      heading: "損害についての責任",
      blocks: [
        {
          type: "paragraph",
          text: "このサイトの情報を使ったことや、サイトが見られなかったことで損害が生じても、運営者は責任を負いません。ただし、運営者にわざと、または重い不注意（故意または重大な過失）があったときは、この限りではありません。",
          tentative: true,
        },
      ],
    },
  ],
};
