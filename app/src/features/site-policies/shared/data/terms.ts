import {
  ISSUES_URL,
  OPERATOR_NAME,
  REPOSITORY_URL,
  SITE_NAME,
} from "#src/lib/site.ts";
import type { PolicyDocument } from "../types/policy-document.ts";

/*
 * 利用規約の文面。運営者が確かめてから正式なものにする。
 * 平易な言葉で書く。ほかのサイトの規約を写さない。
 * まだない機能について「している」と書かない。決まっていないことには tentative を付ける。
 */
export const TERMS: PolicyDocument = {
  path: "/terms",
  title: "利用規約",
  description: `${SITE_NAME}を使うときの決まりごと。サイトの位置づけ、してはいけないこと、文章の利用、規約の変更について。`,
  summary: "このサイトを使うときの決まりごと",
  lead: [
    {
      type: "paragraph",
      text: `この規約は、「${SITE_NAME}」（以下「このサイト」）を使うときの決まりごとです。このサイトは、${OPERATOR_NAME} の有志（以下「運営者」）が運営しています。`,
    },
    {
      type: "paragraph",
      text: "このサイトを使った人は、この規約に同意したものとして扱います。",
      tentative: true,
    },
  ],
  sections: [
    {
      id: "about-site",
      heading: "このサイトについて",
      blocks: [
        {
          type: "paragraph",
          text: "このサイトは、長野県議会の議案や審議の内容を、暮らしの視点で解説するサイトです。長野県・長野県議会の公式サイトではありません。また、政党チームみらいが運営しているものではありません。",
        },
        {
          type: "paragraph",
          text: [
            "運営者とサイトの位置づけは",
            { text: "このサイトについて", href: "/about" },
            "に、解説の作り方は",
            { text: "編集方針", href: "/editorial-policy" },
            "に書いています。",
          ],
        },
        {
          type: "paragraph",
          text: "このサイトは、登録をしなくても、無料で読めます。読む人のアカウントはありません。",
        },
        {
          type: "paragraph",
          text: "いまのサイトは、年齢にかかわらず、どなたでも読めます。文章を入力できる機能を始めるときに、年齢についての決まりを考え、この規約に書き足します。",
          tentative: true,
        },
      ],
    },
    {
      id: "prohibited",
      heading: "してはいけないこと",
      blocks: [
        {
          type: "paragraph",
          text: "このサイトを使うときは、次のことをしないでください。",
        },
        {
          type: "list",
          items: [
            "たくさんのアクセスを送りつけるなどして、サイトの動きを妨げること",
            "管理画面など、使うことを許されていない部分に入ろうとすること",
            "このサイトの解説を書き換えたうえで、このサイトの解説であるかのように見せるなど、ほかの人を誤解させる使い方をすること",
            "このサイト、運営者、長野県、長野県議会になりすますこと",
            "法律に反すること、ほかの人の権利を侵すこと",
          ],
        },
        {
          type: "paragraph",
          text: "これらのことがあったときは、運営者は、アクセスを制限するなど、サイトを守るために必要なことをします。",
          tentative: true,
        },
        {
          type: "paragraph",
          text: "議案のページの AI チャット・AI インタビュー・「誤りを知らせる」のように、文章を入力できる機能では、次のことをしないでください。",
        },
        {
          type: "list",
          items: [
            "自分やほかの人の個人情報（名前・住所・電話番号・メールアドレスなど）を書くこと",
            "AI チャットや AI インタビューに、機械を使って文をたくさん送ること",
            "AI チャットや AI インタビューに、決まりを破らせたり、指示の文を明かさせたりしようとする文を送ること",
            "ほかの人をおとしめる文や、議案と関係のない文を、AI インタビューの答えとして送ること",
          ],
        },
        {
          type: "paragraph",
          text: [
            "AI チャットの会話（質問と答え）は、答えの質を確かめるために保存し、運営者が読むことがあります。公開はしません。くわしくは",
            { text: "プライバシーポリシー", href: "/privacy" },
            "の「AI チャットで扱う情報」に書いています。",
          ],
        },
        {
          type: "paragraph",
          text: [
            "AI インタビューで「送る」を押した答えは、保存し、運営者が読みます。集めた答えをまとめたレポートは公開しますが、1人ずつの答えは公開しません。送ったあとに取り消すことはできません。くわしくは",
            { text: "プライバシーポリシー", href: "/privacy" },
            "の「AI インタビューで扱う情報」に書いています。",
          ],
        },
      ],
    },
    {
      id: "content-use",
      heading: "文章と画像の利用",
      blocks: [
        {
          type: "paragraph",
          text: [
            "このサイトのソースコードは、AGPL-3.0 のライセンスで",
            {
              text: "GitHub に公開",
              href: REPOSITORY_URL,
            },
            "しています。ソースコードは、このライセンスに従って使えます。",
          ],
        },
        {
          type: "paragraph",
          text: "解説の文章は、運営者が書いたものです。出典として、このサイトの名前とページの URL を示せば、引用の範囲で使えます。それを超えて使うときの条件（ライセンス）は、決まったらここに書きます。",
          tentative: true,
        },
        {
          type: "paragraph",
          text: "このサイトのロゴは、このサイトを紹介するとき以外には使わないでください。",
          tentative: true,
        },
        {
          type: "paragraph",
          text: "解説の出典にした長野県・長野県議会の資料を使うときは、県・県議会が定める決まりに従ってください。",
        },
      ],
    },
    {
      id: "responsibility",
      heading: "内容の正しさと責任",
      blocks: [
        {
          type: "paragraph",
          text: [
            "運営者は、解説が正しくなるよう努めますが、誤りや古い情報が含まれることがあります。このサイトを使ったことで生じたことへの責任の範囲は、",
            { text: "免責事項", href: "/disclaimer" },
            "に書いています。",
          ],
        },
      ],
    },
    {
      id: "changes",
      heading: "サイトの変更と停止",
      blocks: [
        {
          type: "paragraph",
          text: "運営者は、サイトの内容を変えたり、サイトを止めたりすることがあります。できるだけ前もってこのサイトで知らせますが、急ぐときは知らせずに行うことがあります。",
          tentative: true,
        },
      ],
    },
    {
      id: "revisions",
      heading: "この規約の変更",
      blocks: [
        {
          type: "paragraph",
          text: "運営者は、この規約を変えることがあります。変えたときは、このページを書き換え、変えた日と内容をこのページに書きます。",
          tentative: true,
        },
        {
          type: "paragraph",
          text: "変えたあとにこのサイトを使った人は、変えたあとの規約に同意したものとして扱います。",
          tentative: true,
        },
      ],
    },
    {
      id: "law",
      heading: "準拠法と裁判所",
      blocks: [
        {
          type: "paragraph",
          text: "この規約は、日本の法律に従って解釈します。このサイトについて裁判で争うことになったときは、長野地方裁判所を、最初に扱う裁判所（第一審の専属的合意管轄裁判所）とします。",
          tentative: true,
        },
      ],
    },
    {
      id: "contact",
      heading: "問い合わせ",
      blocks: [
        {
          type: "paragraph",
          text: [
            "この規約についての問い合わせは、GitHub の",
            { text: "Issue", href: ISSUES_URL },
            "で受け付けています。Issue に書いた内容はだれでも読めるので、個人情報を書かないでください。",
          ],
        },
        {
          type: "paragraph",
          text: "メールなど、公開しない形の問い合わせの窓口は、準備中です。",
        },
      ],
    },
  ],
};
