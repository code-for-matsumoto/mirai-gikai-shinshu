import {
  ISSUES_URL,
  OPERATOR_NAME,
  SECURITY_POLICY_URL,
  SITE_NAME,
} from "#src/lib/site.ts";
import type { PolicyDocument } from "../types/policy-document.ts";

/*
 * プライバシーポリシーの文面。運営者が確かめてから正式なものにする。
 *
 * 実際に扱っている情報と合わせる。新しく情報を扱う機能（AI チャット、
 * インタビュー、誤りの報告、利用状況の計測など）を作るときは、
 * 始める前にここを書き換える。まだない機能について「している」と書かない。
 */
export const PRIVACY_POLICY: PolicyDocument = {
  path: "/privacy",
  title: "プライバシーポリシー",
  description: `${SITE_NAME}が扱う情報と、その使い方。アクセスの記録、管理者のアカウント、これから作る機能で扱う予定の情報について。`,
  summary: "このサイトが扱う情報と、その使い方",
  lead: [
    {
      type: "paragraph",
      text: `このページでは、「${SITE_NAME}」（以下「このサイト」）が、どんな情報を、何のために扱うかを説明します。`,
    },
    {
      type: "paragraph",
      text: "いまのこのサイトでは、読む人に名前やメールアドレスを入力してもらうことはありません。読む人の情報を、このサイトのデータベースに保存してもいません。ただし、サイトを動かすしくみの上で、アクセスの記録が残ります。くわしくは下に書きます。",
    },
  ],
  sections: [
    {
      id: "operator",
      heading: "情報を扱う人",
      blocks: [
        {
          type: "paragraph",
          text: `このサイトの情報を扱うのは、このサイトを運営する ${OPERATOR_NAME} の有志（以下「運営者」）です。`,
        },
        {
          type: "paragraph",
          text: "運営者の住所と代表者は、決まったらここに書き足します。",
          tentative: true,
        },
      ],
    },
    {
      id: "current",
      heading: "いま扱っている情報",
      blocks: [],
      subsections: [
        {
          heading: "ページを見たときの記録（Cloudflare）",
          blocks: [
            {
              type: "paragraph",
              text: "このサイトは、Cloudflare, Inc. のサービス（Cloudflare Workers）の上で動いています。ページを開くと、通信を処理するために、Cloudflare が次の情報を扱います。",
            },
            {
              type: "list",
              items: [
                "端末の IP アドレス",
                "開いたページの URL と日時",
                "ブラウザの種類など、ブラウザがふつうに送る情報",
              ],
            },
            {
              type: "paragraph",
              text: "運営者は、サイトの不具合や不正なアクセスを調べるときに、Cloudflare の管理画面で、これらの記録やアクセスの件数の集計を見ることがあります。これらを、読む人がだれかを調べるためには使いません。",
            },
            {
              type: "paragraph",
              text: "運営者が見られる記録が残る期間は、Cloudflare の設定によって決まります。期間を確かめて、ここに書き足します。",
              tentative: true,
            },
            {
              type: "paragraph",
              text: [
                "Cloudflare が情報をどう扱うかは、",
                {
                  text: "Cloudflare のプライバシーポリシー",
                  href: "https://www.cloudflare.com/privacypolicy/",
                },
                "に書かれています。",
              ],
            },
          ],
        },
        {
          heading: "Cookie",
          blocks: [
            {
              type: "paragraph",
              text: "このサイトのプログラムは、読む人が見るページで Cookie を発行していません。",
            },
            {
              type: "paragraph",
              text: "管理者がログインしたときだけ、ログインした状態を保つための Cookie を使います。",
            },
          ],
        },
        {
          heading: "管理者のアカウント",
          blocks: [
            {
              type: "paragraph",
              text: "このサイトにログインできるのは、運営者の中の管理者だけです。読む人が登録するしくみはありません。管理者について、次の情報を保存しています。",
            },
            {
              type: "list",
              items: [
                "名前（表示名）とメールアドレス",
                "パスワード（そのままではなく、元に戻せない形（ハッシュ）に変えたもの）",
                "ログインの記録（ログインした日時、有効期限、ログインに使った端末の IP アドレスとブラウザの種類）",
              ],
            },
            {
              type: "paragraph",
              text: "これらは、管理者がログインして管理画面を使えるようにするためだけに使います。",
            },
            {
              type: "paragraph",
              text: "管理者でなくなった人の情報は、消します。",
              tentative: true,
            },
          ],
        },
        {
          heading: "GitHub での問い合わせ",
          blocks: [
            {
              type: "paragraph",
              text: [
                "誤りの指摘や問い合わせは、GitHub の",
                { text: "Issue", href: ISSUES_URL },
                "で受け付けています。Issue に書いた内容と GitHub のアカウント名は、だれでも見られる形で公開されます。個人情報を書かないでください。",
              ],
            },
            {
              type: "paragraph",
              text: [
                "GitHub での情報の扱いは、",
                {
                  text: "GitHub のプライバシーに関する説明",
                  href: "https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement",
                },
                "に書かれています。",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "planned",
      heading: "これから作る機能で扱う予定の情報",
      blocks: [
        {
          type: "paragraph",
          text: "次の機能を作る予定です。どれも、まだ動いていません。それぞれの機能を始める前に、何を集め、何に使い、どこに送り、いつまで持つかを、このページに書き足します。書き足す前に、情報を集め始めることはしません。",
        },
        {
          type: "list",
          items: [
            "誤りの報告の窓口: 解説の誤りを、サイトの中から知らせてもらう機能です。名前やメールアドレスは求めず、書いてもらった文章を受け取る予定です。",
            "AI チャット: 議案について AI に質問できる機能です。入力した文章は、答えを作るために、AI のサービスを提供する会社（OpenAI、Anthropic など）に、Cloudflare の AI Gateway を通して送る予定です。会話は保存し、登録のいらない一時的な目印（匿名のセッション）で区別する予定です。",
            "AI インタビュー: 議案について、AI が聞き手になって意見をたずねる機能です。何を保存し、どう使うかは、作るときに決めてここに書きます。",
            "利用状況の計測: どのページがどれくらい読まれているかを知るための計測です。方法は決まっていません。",
          ],
        },
        {
          type: "paragraph",
          text: "AI チャットとインタビューの本文は、エラーの記録や外部の監視サービスに出しません。",
        },
      ],
    },
    {
      id: "principles",
      heading: "情報の扱いの決まり",
      blocks: [
        {
          type: "list",
          items: [
            "扱う情報は、このページに書いた目的のためだけに使います。",
            "法律で求められたときを除いて、本人の同意なく、ほかの人や会社に渡しません。ただし、このページに書いた、サイトを動かすために使うサービス（Cloudflare など）が扱う分は除きます。",
            "請願・陳情を出した人の名前と住所は、保存も表示もしません。",
          ],
        },
      ],
    },
    {
      id: "security",
      heading: "安全のための取り組み",
      blocks: [
        {
          type: "list",
          items: [
            "通信は暗号化（HTTPS）しています。",
            "管理画面を使えるのは管理者だけです。管理者のパスワードは、元に戻せない形で保存しています。",
            "このサイトのソースコードは公開しています。情報の扱い方を、だれでもコードで確かめられます。",
          ],
        },
        {
          type: "paragraph",
          text: [
            "セキュリティ上の問題を見つけたときは、公開の Issue ではなく、",
            { text: "セキュリティポリシー", href: SECURITY_POLICY_URL },
            "の手順で知らせてください。",
          ],
        },
      ],
    },
    {
      id: "requests",
      heading: "情報の開示や削除を求めるとき",
      blocks: [
        {
          type: "paragraph",
          text: "このサイトが持っているご自身の情報について、開示・訂正・削除などを求めるときの窓口は、準備中です。決まったらここに書きます。",
          tentative: true,
        },
      ],
    },
    {
      id: "revisions",
      heading: "このページの変更",
      blocks: [
        {
          type: "paragraph",
          text: "扱う情報が変わるときは、その前にこのページを書き換えます。変えた日と内容は、このページに書きます。",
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
            "このページについての問い合わせは、GitHub の",
            { text: "Issue", href: ISSUES_URL },
            "で受け付けています。Issue に書いた内容はだれでも読めるので、個人情報を書かないでください。公開しない形の問い合わせの窓口は、準備中です。",
          ],
        },
      ],
    },
  ],
};
