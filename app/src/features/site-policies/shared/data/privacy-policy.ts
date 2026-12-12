import {
  CHAT_RETENTION_DAYS,
  CHAT_SESSION_COOKIE_NAME,
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HASH_RETENTION_HOURS,
  CHAT_SESSION_HOURLY_LIMIT,
  MAX_CHAT_HISTORY_EXCHANGES,
} from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import { INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES } from "#src/features/bill-interviews/shared/types/interview-report-values.ts";
import { INTERVIEW_STANCE_LABELS } from "#src/features/bill-interviews/shared/utils/interview-labels.ts";
import {
  INTERVIEW_REQUEST_RETENTION_DAYS,
  INTERVIEW_SESSION_COOKIE_NAME,
  INTERVIEW_SESSION_DAILY_LIMIT,
  INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT,
  INTERVIEW_SESSION_HASH_RETENTION_HOURS,
  INTERVIEW_SESSION_HOURLY_LIMIT,
} from "#src/features/bill-interviews/shared/utils/interview-settings.ts";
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
  description: `${SITE_NAME}が扱う情報と、その使い方。アクセスの記録、誤りの報告、AI チャット、AI インタビュー、管理者のアカウント、これから作る機能で扱う予定の情報について。`,
  summary: "このサイトが扱う情報と、その使い方",
  lead: [
    {
      type: "paragraph",
      text: `このページでは、「${SITE_NAME}」（以下「このサイト」）が、どんな情報を、何のために扱うかを説明します。`,
    },
    {
      type: "paragraph",
      text: "いまのこのサイトでは、読む人に名前やメールアドレスを入力してもらうことはありません。このサイトのデータベースに保存する読む人の情報は、読む人が自分で送った誤りの報告（書いた文章と、報告したページの URL）、AI チャットの会話（質問と答えの文章）、AI インタビューで「送る」を押した答えと、それぞれの使った量だけです。ほかに、サイトを動かすしくみの上で、アクセスの記録が残ります。くわしくは下に書きます。",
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
          text: "運営者の代表は原 伶磨（Code for Matsumoto 代表）です。事務局は合同会社堰（長野県松本市大手3丁目3-9 NTT東日本大名町ビル 1F）が務めています。",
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
              text: "運営者は、これらの記録を書き出して別の場所に保存することはしません。Cloudflare の管理画面で見られる記録が残る期間は、Cloudflare の定めによります。",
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
              text: "ただし、AI チャットで質問を送ったときと、AI インタビューを始めたときだけ、回数を数えるための Cookie をそれぞれ1つ発行します（下の「AI チャットで扱う情報」と「AI インタビューで扱う情報」）。",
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
              text: "管理者でなくなった人は、ログインできないように止めます。だれがどの操作をしたかの記録（操作の記録）を残すため、名前とメールアドレスは消さずに残します。",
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
          text: "画面の下の「わからないことを AI に質問する」では、質問を送ると、AI が、そのページの議案の情報や、このサイトの解説・用語集などをもとに答えます。材料にないことや新しい情報は、AI がウェブを検索して答えることがあります。このとき、次の情報を受け取り、保存します。",
        },
        {
          type: "list",
          items: [
            "質問の文章と、AI の答えの文章（1回の質問と答えごと）",
            "議案のページで質問したときは、どの議案のページで質問したか、受け付けた日時、同じページで続けて質問したときに、それを1つの会話にまとめるための目印（会話ごとのランダムな文字の並び）",
            "答えの結果（答えた・途中で止めた・失敗した・回数の上限で断った など）、答えに出典の番号が書かれていたときはその番号、AI が使った量（トークンの数）と費用の目安（ウェブ検索の料金を含む）、答えにかかった時間",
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
              text: "AI が答えのためにウェブを検索するときは、AI が質問をもとに作った検索の語が、Anthropic を通して、Anthropic が使う検索のサービスに送られます。AI には、検索の語に個人の情報を入れないよう指示していますが、質問に個人の情報を書かないでください。",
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
                "もあわせて見てください。Anthropic の商用サービスの規約では、API で送られた文章を、原則として AI の学習に使わないとしています。",
              ],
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
              text: "自分の送った会話を消してほしいときは、その議案のページの「誤りを知らせる」から、会話をしたおおよその日時と、消してほしいことを書いて知らせてください（知らせた内容は公開しません）。このサイトは送った人を見分ける情報を持たないため、どの会話か見分けられないときは、消せないことがあります。",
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
      id: "ai-interview",
      heading: "AI インタビューで扱う情報",
      blocks: [
        {
          type: "paragraph",
          text: "議案のページの「インタビューに答える」から、AI の質問に答えて、議案についての声を届けられます（運営者がインタビューを開いた議案だけ）。AI が1回に1つずつ、5〜8つの質問をし、最後に答えをまとめた要約を見せます。あなたは、要約を見てから「送る」か「やめる」を選びます。",
        },
        {
          type: "paragraph",
          text: "「送る」を押したときだけ、次の情報を、このサイトのデータベースに保存します。",
        },
        {
          type: "list",
          items: [
            "AI の質問と、あなたの答えの文章",
            "AI がまとめた要約の文章（あなたが見て、送ったもの）",
            `立場（選んだときだけ。「${Object.values(INTERVIEW_STANCE_LABELS).join("」「")}」から選びます）`,
            "どの議案のインタビューか、受け付けた日時、始める前に示した説明の版",
          ],
        },
        {
          type: "paragraph",
          text: "「やめる」を押したときや、途中でページを離れたときは、答えの文章を保存しません。",
        },
        {
          type: "paragraph",
          text: "名前・住所・電話番号・メールアドレスなどの連絡先は、たずねません。答えた人の IP アドレス・ブラウザの種類・どのページから来たか（リファラ）・Cookie の値は、答えと一緒に保存しません（2026-12-11 に運営者が決めた）。",
        },
        {
          type: "paragraph",
          text: "答えに、名前・住所・電話番号・メールアドレス・勤め先など、あなたやほかの人がだれか分かることを書かないでください。",
        },
      ],
      subsections: [
        {
          heading:
            "使いみちと、公開するもの・しないもの（2026-12-11 に運営者が決めた）",
          blocks: [
            {
              type: "list",
              items: [
                "集めた答えをまとめたレポートを、このサイトで公開します。レポートは、議員・会派・政党・県民のだれでも参考にできます。議員や政党が、政治活動の参考にすることも含みます。",
                "特定の議員・会派・政党だけに、答えやレポートを渡すことはしません。",
                "1人ずつの答え（対話の文章と要約）は、公開しません。レポートに、答えの文章をそのまま載せることもしません。",
                "答えを読むのは、管理画面にログインできる運営者（管理者）だけです。管理者は、答えを1件ずつ読んで、レポートの材料に含めるかを決めます。",
                "受け付けたあと、AI が、個人の情報・誹謗中傷・議案と関係のない内容が含まれていないかを確かめ、疑いがあれば印を付けます。印は、管理者が判断するための手がかりで、印だけで答えを消したり公開したりはしません。",
                "このサイトから、答えを AI の学習のために渡すことはしません。",
                "答えの文章は、エラーの記録や外部の監視サービスには出しません。",
              ],
            },
            {
              type: "paragraph",
              text: "レポートは、管理者がボタンを押したときだけ作ります。管理者が「含める」とした答えだけを材料に、AI が論点ごとにまとめた下書きを作り、運営者が答えと見比べて確かめ、直してから公開します。自動で公開することはありません。",
            },
            {
              type: "paragraph",
              text: `レポートには、もとにした答えの件数、答えが届いた期間、選ばれた立場ごとの件数を載せます（件数は、AI ではなく答えの記録から数えます）。答えの文章をそのまま載せたり、だれの答えか分かることを書いたりはしません。レポートは、もとにした答えが${INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES}件以上のときだけ公開します。レポートのページは、議案のページとインタビューのページからリンクします。`,
            },
            {
              type: "paragraph",
              text: "レポートを AI に作らせた記録（どの答えを材料にしたかの番号と件数、文字数、AI が使った量と費用の目安、結果）を残します。この記録に、答えの文章と、AI が書いた文章は入れません。",
            },
          ],
        },
        {
          heading: "AI の会社に送るもの",
          blocks: [
            {
              type: "paragraph",
              text: "次の質問と要約を作るために、それまでの質問と答えを、Cloudflare の AI Gateway を通して、AI のサービスを提供する Anthropic, PBC に送ります。あわせて、その議案のこのサイトの解説と、運営者が決めた「聞きたいこと」と「質問の柱」を送ります。「送る」を押したあとは、上の確かめのために、質問・答え・要約を送ります。",
            },
            {
              type: "paragraph",
              text: "レポートを作るときは、管理者が「含める」とした答え（質問・答え・要約・選んだ立場）を、同じく AI Gateway を通して Anthropic に送ります。あわせて、議案の会期・番号・件名と、「聞きたいこと」と「質問の柱」を送ります。答えの番号や受け付けた日時は送りません。",
            },
            {
              type: "paragraph",
              text: "AI Gateway には、送った文章と AI の文章を記録しない設定で送ります（使った量などの数は記録されます）。",
            },
            {
              type: "paragraph",
              text: [
                "Anthropic が、送られた文章をどう扱うか（どれだけの期間持つか、AI の学習に使うか）は、Anthropic の規約と、運営者の契約の設定によって決まります。",
                {
                  text: "Anthropic のプライバシーポリシー",
                  href: "https://www.anthropic.com/legal/privacy",
                },
                "もあわせて見てください。Anthropic の商用サービスの規約では、API で送られた文章を、原則として AI の学習に使わないとしています。",
              ],
            },
          ],
        },
        {
          heading: "保存する期間と、取り消し",
          blocks: [
            {
              type: "paragraph",
              text: "「送る」を押した答えを保存する期間は、決めていません（2026-12-11 に運営者が決めた）。個人の情報が書かれていた答えなど、運営者が残すべきでないと判断した答えは、管理者が1件ずつ消します。",
            },
            {
              type: "paragraph",
              text: "名前や連絡先を受け取らないので、送ったあとは、どの答えがあなたのものか、運営者は見分けられません。そのため、送ったあとに取り消したり、消してもらったりすることはできません。始める前の画面でも、このことを示し、同意してもらってから始めます。",
            },
            {
              type: "paragraph",
              text: `答えの文章とは別に、使った量の記録（どの議案か、日時、質問・要約などの種類、AI が使った量（トークンの数）と費用の目安、結果）を残します。この記録に答えの文章は入れません。記録は${INTERVIEW_REQUEST_RETENTION_DAYS}日たったら消し、回数を数えるための目印（Cookie の値のハッシュ）は${INTERVIEW_SESSION_HASH_RETENTION_HOURS}時間たったら消します。`,
            },
          ],
        },
        {
          heading: "回数を数えるための Cookie",
          blocks: [
            {
              type: "paragraph",
              text: `インタビューを始めたときに、「${INTERVIEW_SESSION_COOKIE_NAME}」という名前の Cookie を1つ発行します。中身はランダムな文字の並びで、名前とは結びつけていません。1人あたりの回数の上限（質問と要約は1時間に${INTERVIEW_SESSION_HOURLY_LIMIT}回・24時間に${INTERVIEW_SESSION_DAILY_LIMIT}回、「送る」は24時間に${INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT}回）を数えるためだけに使います。保存した答えとは結びつけません。`,
            },
            {
              type: "paragraph",
              text: "この Cookie は、インタビューの送り先にだけ送られ、ほかのページを開いたときには送られません。有効な期間は1日です。",
            },
            {
              type: "paragraph",
              text: "このほか、サイト全体で、短い時間と1日に受け付ける回数と、1日の費用に上限を設けています。上限に達すると、時間をおいて試すよう表示します。",
            },
          ],
        },
        {
          heading: "画面の対話",
          blocks: [
            {
              type: "paragraph",
              text: "「送る」を押すまでの対話は、ブラウザに開いているそのページの中にだけあります（ブラウザの保存領域や Cookie には残しません）。ページを離れたり読み込み直したりすると消えます。",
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
          text: "次の機能を作る予定です。まだ動いていません。機能を始める前に、何を集め、何に使い、どこに送り、いつまで持つかを、このページに書き足します。書き足す前に、情報を集め始めることはしません。",
        },
        {
          type: "list",
          items: [
            "利用状況の計測: どのページがどれくらい読まれているかを知るための計測です。方法は決まっていません。",
          ],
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
            "法律で求められたときを除いて、本人の同意なく、ほかの人や会社に渡しません。ただし、このページに書いた、サイトを動かすために使うサービス（Cloudflare、AI チャットの答えと AI インタビューの質問・要約を作る Anthropic など）が扱う分は除きます。",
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
          text: "このサイトが持っているご自身の情報について、開示・訂正・削除などを求めるときは、下の「問い合わせ」の窓口か、議案のページの「誤りを知らせる」から知らせてください。ただし、このサイトは AI チャット・AI インタビュー・誤りの報告で送った人を見分ける情報を持たないため、だれの情報か確かめられず、応じられないことがあります。",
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
