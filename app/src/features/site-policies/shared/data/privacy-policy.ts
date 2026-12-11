import {
  CHAT_RETENTION_DAYS,
  CHAT_SESSION_COOKIE_NAME,
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HASH_RETENTION_HOURS,
  CHAT_SESSION_HOURLY_LIMIT,
  MAX_CHAT_HISTORY_EXCHANGES,
} from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import { RESOLVED_REPORT_RETENTION_DAYS } from "#src/features/error-reports/shared/utils/error-report-settings.ts";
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
  description: `${SITE_NAME}が扱う情報と、その使い方。アクセスの記録、誤りの報告、AI チャット、管理者のアカウント、これから作る機能で扱う予定の情報について。`,
  summary: "このサイトが扱う情報と、その使い方",
  lead: [
    {
      type: "paragraph",
      text: `このページでは、「${SITE_NAME}」（以下「このサイト」）が、どんな情報を、何のために扱うかを説明します。`,
    },
    {
      type: "paragraph",
      text: "いまのこのサイトでは、読む人に名前やメールアドレスを入力してもらうことはありません。このサイトのデータベースに保存する読む人の情報は、読む人が自分で送った誤りの報告（書いた文章と、報告したページの URL）と、AI チャットの会話（質問と答えの文章）と使った量だけです。ほかに、サイトを動かすしくみの上で、アクセスの記録が残ります。くわしくは下に書きます。",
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
              text: "ただし、AI チャットで質問を送ったときだけ、質問の回数を数えるための Cookie を1つ発行します（下の「AI チャットで扱う情報」）。",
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
                "でも受け付けています。Issue に書いた内容と GitHub のアカウント名は、だれでも見られる形で公開されます。個人情報を書かないでください。公開されない形で誤りを知らせるときは、議案のページの「誤りを知らせる」を使ってください（下の「誤りの報告で受け取る情報」）。",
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
      id: "error-reports",
      heading: "誤りの報告で受け取る情報",
      blocks: [
        {
          type: "paragraph",
          text: "議案のページの「誤りを知らせる」から送られた報告について、次のものを、このサイトのデータベースに保存します。",
        },
        {
          type: "list",
          items: [
            "書いた文章（どこが、どう違うか。根拠の資料の URL を書いたときは、それも含みます）",
            "報告したページの URL（このサイトの中のページの場所だけ）",
            "受け付けた日時",
          ],
        },
        {
          type: "paragraph",
          text: "名前・メールアドレスなどの連絡先は、たずねません。送った人の IP アドレス・ブラウザの種類・どのページから来たか（リファラ）も、保存しません。送るときに Cookie は使いません。そのため、返事はできません。",
        },
        {
          type: "paragraph",
          text: "文章に、名前・住所・電話番号・メールアドレスなど、個人の情報を書かないでください。",
        },
      ],
      subsections: [
        {
          heading: "使いみちと、公開しないこと",
          blocks: [
            {
              type: "list",
              items: [
                "報告は、書かれた誤りを確かめ、直すためだけに使います。",
                "報告そのものは公開しません。読むのは、管理画面にログインできる運営者（管理者）だけです。",
                [
                  "誤りだとわかって直したときは、直した内容を",
                  { text: "訂正の履歴", href: "/corrections" },
                  "に載せます。そこに、報告の文章や、報告があったことを書き写すことはしません。",
                ],
                "管理者は、確かめた結果のメモを報告に書き足し、対応を終えたことを記録します（だれが、いつ対応したか）。",
              ],
            },
          ],
        },
        {
          heading: "保存する期間",
          blocks: [
            {
              type: "paragraph",
              text: `報告は、運営者が対応を終えてから${RESOLVED_REPORT_RETENTION_DAYS}日たったら、データベースから消します。対応を終えるまでは残します。`,
              tentative: true,
            },
          ],
        },
        {
          heading: "連続した送信を防ぐしくみ",
          blocks: [
            {
              type: "paragraph",
              text: "同じ文章を続けて送ったときは、2件目を保存しません。また、サイト全体で、短い時間と1日に受け付ける件数に上限を設けています。上限に達すると、時間をおいて送り直すよう表示します。これらは、保存した報告の件数と文章だけで判断し、送った人を見分ける情報（IP アドレスなど）は使いません。",
            },
            {
              type: "paragraph",
              text: "報告の文章は、ページの URL に載せずに送ります。上の「ページを見たときの記録」には、ほかのページを開いたときと同じく、送ったときの IP アドレスや日時が Cloudflare の記録として残りますが、文章は残りません。",
            },
          ],
        },
      ],
    },
    {
      id: "ai-chat",
      heading: "AI チャットで扱う情報",
      blocks: [
        {
          type: "paragraph",
          text: "議案のページの「この議案について AI に質問する」では、質問を送ると、AI がその議案の解説をもとに答えます。このとき、次の情報を受け取り、保存します。",
        },
        {
          type: "list",
          items: [
            "質問の文章と、AI の答えの文章（1回の質問と答えごと）",
            "どの議案のページで質問したか、受け付けた日時、同じページで続けて質問したときに、それを1つの会話にまとめるための目印（会話ごとのランダムな文字の並び）",
            "答えの結果（答えた・途中で止めた・失敗した・回数の上限で断った など）、答えが示した出典の番号、AI が使った量（トークンの数）と費用の目安、答えにかかった時間",
            "回数を数えるための Cookie の値を、元に戻せない形（ハッシュ）に変えたもの（下の「回数を数えるための Cookie」）",
          ],
        },
        {
          type: "paragraph",
          text: "名前・メールアドレスなどの連絡先は、たずねません。送った人の IP アドレス・ブラウザの種類・どのページから来たか（リファラ）・Cookie の値そのものは、保存しません。",
        },
        {
          type: "paragraph",
          text: "文章に、名前・住所・電話番号・メールアドレスなど、個人の情報を書かないでください。",
        },
      ],
      subsections: [
        {
          heading: "使いみちと、見る人",
          blocks: [
            {
              type: "list",
              items: [
                "保存した会話は、AI の答えの誤りを見つけて、解説と AI への指示を直すため、また、チャットが悪用されていないかに気づくために使います。",
                "会話は公開しません。読むのは、管理画面にログインできる運営者（管理者）だけです。",
                "このサイトから、会話を AI の学習のために渡すことはしません。",
                "質問と答えの文章は、エラーの記録や外部の監視サービスには出しません。",
              ],
            },
          ],
        },
        {
          heading: "AI の会社に送るもの",
          blocks: [
            {
              type: "paragraph",
              text: `質問の文章と、同じページで続けて質問したときの直近のやりとり（${MAX_CHAT_HISTORY_EXCHANGES}往復まで）を、答えを作るために、Cloudflare の AI Gateway を通して、AI のサービスを提供する Anthropic, PBC に送ります。あわせて、答えの材料として、その議案のこのサイトの解説と出典の一覧などを送ります。`,
            },
            {
              type: "paragraph",
              text: "AI Gateway には、送った文章と答えの文章を記録しない設定で送ります（使った量などの数は記録されます）。",
            },
            {
              type: "paragraph",
              text: [
                "Anthropic が、送られた文章をどう扱うか（どれだけの期間持つか、AI の学習に使うか）は、Anthropic の規約と、運営者の契約の設定によって決まります。",
                {
                  text: "Anthropic のプライバシーポリシー",
                  href: "https://www.anthropic.com/legal/privacy",
                },
                "もあわせて見てください。運営者の設定を確かめて、ここに書き足します。",
              ],
              tentative: true,
            },
          ],
        },
        {
          heading: "保存する期間",
          blocks: [
            {
              type: "paragraph",
              text: `会話（質問と答えの文章）とその記録は、受け付けてから${CHAT_RETENTION_DAYS}日たったら、データベースから消します（片づけは1日2回なので、消えるまでに最長で半日ほど遅れます）。回数を数えるための目印（Cookie の値のハッシュ）は、${CHAT_SESSION_HASH_RETENTION_HOURS}時間たったら、同じ片づけで消します。`,
            },
            {
              type: "paragraph",
              text: "個人の情報が書かれていた会話など、運営者が残すべきでないと判断した会話は、期間を待たずに消します。",
            },
            {
              type: "paragraph",
              text: "自分の送った会話を消してほしいときの連絡の方法は、決まっていません。このサイトは送った人を見分ける情報を持たないため、どの会話かを確かめる方法とあわせて決めて、ここに書きます。",
              tentative: true,
            },
          ],
        },
        {
          heading: "回数を数えるための Cookie",
          blocks: [
            {
              type: "paragraph",
              text: `最初に質問を送ったときに、「${CHAT_SESSION_COOKIE_NAME}」という名前の Cookie を1つ発行します。中身はランダムな文字の並びで、名前とは結びつけていません。1人あたりの質問の回数の上限（1時間に${CHAT_SESSION_HOURLY_LIMIT}回、24時間に${CHAT_SESSION_DAILY_LIMIT}回）を数えるためだけに使います。`,
            },
            {
              type: "paragraph",
              text: "この Cookie は、質問の送り先にだけ送られ、ほかのページを開いたときには送られません。有効な期間は1日です。",
            },
            {
              type: "paragraph",
              text: "このほか、サイト全体で、短い時間と1日に受け付ける質問の回数と、1日の費用に上限を設けています。上限に達すると、時間をおいて質問するよう表示します。",
            },
          ],
        },
        {
          heading: "画面の会話",
          blocks: [
            {
              type: "paragraph",
              text: "画面に出ている会話は、ブラウザに開いているそのページの中にだけあり、ページを離れたり読み込み直したりすると、画面からは消えます（ブラウザの保存領域には残しません）。上のとおり、サーバーには保存した会話が残ります。",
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
            "AI インタビュー: 議案について、AI が聞き手になって意見をたずねる機能です。何を保存し、どう使うかは、作るときに決めてここに書きます。",
            "利用状況の計測: どのページがどれくらい読まれているかを知るための計測です。方法は決まっていません。",
          ],
        },
        {
          type: "paragraph",
          text: "AI インタビューの本文は、エラーの記録や外部の監視サービスに出しません。",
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
            "法律で求められたときを除いて、本人の同意なく、ほかの人や会社に渡しません。ただし、このページに書いた、サイトを動かすために使うサービス（Cloudflare、AI チャットの答えを作る Anthropic など）が扱う分は除きます。",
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
