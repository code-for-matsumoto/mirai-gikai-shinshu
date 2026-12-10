# 復旧の手順

サイトや取り込みが壊れたときに、元に戻すための手順です。開発をする人が使います（Issue #32）。

- **本番（`production`）に対する操作は、運営者に確かめてから行います**（`AGENTS.md` の「判断に迷ったとき」の3）。この文書の例は、どれもステージング（`staging`）に向けて書いています。本番で行うときは、`staging` を `production` に読み替えます
- コマンドは `app/` で実行します。デプロイ先に向けた Void のコマンドは、必ず `node scripts/with-target.ts <デプロイ先> void ...` の形で実行します（`AGENTS.md` の「デプロイ」）
- 手元からの操作には、Cloudflare へのログインが要ります（`npx void cloudflare login`。確かめるのは `npx void cloudflare status`）
- 1.2・2・3.1・5 の手順は、2026-12-11 にステージングで通しました。**「未確認」と書いた手順は、まだ通していません。** 通したら、この文書の「未確認」を外し、通した日を書きます
- 取り込みの記録・ログ・Issue に、インタビューやチャットの本文、請願者の名前を書き写しません

## 0. まず、どこが壊れているかを見る

| 見るもの | 分かること |
|---|---|
| 管理画面のトップ（`/admin`）の「取り込みの状態」 | 取り込みの失敗、長く完了していないこと、止まっているかもしれない実行、続けて読めないページ |
| 管理画面の「取り込み」（`/admin/imports`） | 実行ごとの結果と失敗の理由、ページごとの取得の記録（「失敗したものだけ」で絞れる） |
| `https://<サイト>/api/health` | 200 と `{"ok":true}` なら、Worker が動いていて DB に届いている。503 と `{"ok":false}` なら、DB に届いていない |
| `node scripts/with-target.ts staging void project status` | 動いている版（`live`）と、これまでの版の ID・マイグレーションの数 |
| Cloudflare のダッシュボード（Workers & Pages → Worker → Logs） | 最近のエラーのログ。`void project logs` は、手元で試すと何も出さずに止まったままになるので使わない（止めると `app/void.lock.json` が残る。`AGENTS.md` の「デプロイ先の分け方」のとおりに片づける） |
| GitHub の Actions の「App Deploy」のログ | デプロイが通ったか。マイグレーションを当てる前の「戻すための目印」 |

壊れ方ごとに、次の節を使います。

| 起きたこと | 節 |
|---|---|
| デプロイのあとに、サイトや管理画面が動かなくなった | [2](#2-デプロイを前の版に戻す)（DB の形も変わったなら [1](#1-d1-を前の時点に戻すtime-travel) も） |
| DB の中身を壊してしまった（誤ったマイグレーション、誤った SQL） | [1](#1-d1-を前の時点に戻すtime-travel) |
| 取り込みが失敗する、読めないページがある | [3](#3-県議会サイトの形が変わって取得が壊れたとき) |
| 誤った内容を公開してしまった | [4](#4-誤った内容を公開してしまったとき) |
| 管理画面にログインできない | [5](#5-管理者がログインできなくなったとき) |

## 1. D1 を前の時点に戻す（Time Travel）

D1 は、過去の時点の中身を保っています（Workers Free で7日、Workers Paid で30日）。戻すと、**その時点よりあとの書き込みは、すべて消えます**（管理画面での公開・編集、取り込みの結果、ログインのセッションも）。

### 1.1 デプロイのときの「戻すための目印」を使う（マイグレーションを取り消すとき）

1. GitHub の Actions で、そのデプロイの「App Deploy」の実行を開き、「Deploy」のステップのログを見る。マイグレーションを当てたデプロイには、次のような行がある（マイグレーションがないデプロイには出ない）
   ```text
   Saved a D1 restore point before applying 1 migration.
   To undo these migrations, restore this point (discards every later write):
     void db restore --platform cloudflare --bookmark=00000085-0000024c-00004ef2-0a83ea2f
   ```
   手元から `pnpm deploy:staging` でデプロイしたときは、手元の画面に同じ行が出ます
2. その DB の形を前提にしたコードが動いているなら、先に[2](#2-デプロイを前の版に戻す)でデプロイを戻す
3. ログの `void db restore ...` の部分を、`node scripts/with-target.ts staging` に続けて実行する。確認を聞かれるので、デプロイ先と目印を見てから答える
   ```bash
   node scripts/with-target.ts staging void db restore --platform cloudflare --bookmark=<目印>
   ```
4. 終わると、「この復元を取り消すコマンド」（`To undo this restore, run ...`）が出る。どこかに控えておく（作業の Issue には、目印だけを書く）
5. `/api/health` が 200 を返すこと、管理画面で会期と議案が見えることを確かめる
6. 戻したマイグレーションを直すか消してから、もう一度デプロイする。復元はマイグレーションの記録も巻き戻すので、次のデプロイで当て直される

（目印を指定して戻すコマンドは、1.2 の取り消しで通した。デプロイのログの目印を使う流れは未確認）

### 1.2 時刻を指定して戻す（誤った SQL や操作で中身を壊したとき）

1. 壊した時刻を確かめる（管理画面の記録、作業の記録、Cloudflare のダッシュボードのログなど）。**壊す前の時刻**を、タイムゾーンつきで書く（日本時間なら `+09:00`。例: `2026-12-10T09:30:00+09:00`）
2. その時刻からあとに、残したい書き込み（公開・編集）がないかを、運営者に確かめる。あれば、戻したあとに手でやり直す
3. 戻す
   ```bash
   node scripts/with-target.ts staging void db restore --platform cloudflare --timestamp 2026-12-10T09:30:00+09:00
   ```
4. 出てきた「この復元を取り消すコマンド」を控える
5. `/api/health` と管理画面で確かめる。公開ページは、キャッシュのため、しばらく古いまま見えることがある（`AGENTS.md` の「Void を使うときの注意」）

- 戻したことを取り消すときは、4 で控えたコマンドに `--platform cloudflare` を足して実行する（出てくるコマンドには付いていない）
  ```bash
  node scripts/with-target.ts staging void db restore --platform cloudflare --bookmark=<出てきた目印>
  ```
- 端末でないところ（スクリプトなど）から実行するときは、`--yes` が要る

- 7日（または30日）より前には戻せません。それより古いマイグレーションは、打ち消すマイグレーションを新しく作って直します

## 2. デプロイを前の版に戻す

1. 動いている版と、前の版の ID を見る
   ```bash
   node scripts/with-target.ts staging void project status
   ```
   Cloudflare のダッシュボード（Workers & Pages → Worker → Deployments）でも見られます
2. 前の版に戻す。版の ID を省くと、選ぶ画面が出る
   ```bash
   node scripts/with-target.ts staging void project rollback <版の ID> --platform cloudflare
   ```
   DB の形（マイグレーションの数）が違う版に戻すときは、確認が出ます。**コードだけを戻しても、DB の形は戻りません。** 前の版が新しい形の DB で動かないときは、[1.1](#11-デプロイのときの戻すための目印を使うマイグレーションを取り消すとき) で DB も戻す
3. `/api/health`、トップページ、管理画面を開いて確かめる
4. 原因を直した PR を `develop` に入れると、ふつうにデプロイされる（戻した版は、次のデプロイで置き換わる）

- 戻したあとで、元の版に戻すときも、同じコマンドに元の版の ID を渡す
- 戻すと、手元の `app/deploy/staging.lock.json` に1行（`// void:published-traffic:...`）が足される。コミットしないで、`git checkout app/deploy/staging.lock.json` で元に戻す（2026-12-11 に、足さないままの記録で、次のデプロイが通ることを確かめた）

- secret を変えたあとは、Cloudflare が前の版への切り替えを断ることがあります（エラー `10220`）。そのときは、直した版をデプロイして直します
- 定期実行（cron）と Workflow の設定も、その版のものに戻ります（Void が記録しているとき）

## 3. 県議会サイトの形が変わって取得が壊れたとき

### 3.1 どこで読めなかったかを見る

1. 管理画面の「取り込み」で「失敗したものだけ」を開く。結果ごとの意味は次のとおり

   | 結果 | 意味 | まずやること |
   |---|---|---|
   | 読めなかった（`unreadable`） | ページは取れたが、見出しや表が見つからない。ページの形が変わった可能性がある | 3.2 |
   | 通信の失敗（`fetch_failed`） | つながらない、または HTTP の状態が 200 番台でない | 県のサイトをブラウザで開いてみる。一時的なら、次の取り込みで直る。URL が変わったなら 3.2 |
   | 反映の失敗（`import_failed`） | 読めたが、DB への書き込みに失敗した | 失敗の内容を見て、コードか DB を直す |

2. 記録の「失敗の理由」は、`種類: 内容: どこで` の形です。種類（`error_kind`）は `src/features/assembly-site/shared/types/parse-result.ts` の `PARSE_ERROR_KINDS`（`table_not_found` なら表が見つからない、`unknown_result` なら知らない議決結果の語 など）
3. 管理画面に出ない古い記録は、DB を直接見る
   ```bash
   node scripts/with-target.ts staging void db execute --remote "select fetched_at, page_kind, outcome, error_kind, error_message, url from fetch_records where outcome != 'succeeded' order by fetched_at desc limit 20"
   ```

### 3.2 読み取りを直す

1. 読めなかったページを、作業用の場所（リポジトリの外）に保存する。県のサイトに負担をかけないよう、1ページずつ、何度も取りに行かない
   ```bash
   curl -sS -o /tmp/page.html "<読めなかった URL>"
   ```
   文字コードが UTF-8 とは限りません（`decode-html.ts` が `Content-Type` と `<meta charset>` から決めている）
2. 読み取りの規則を探す。ページの種類ごとに `src/features/assembly-site/shared/utils/` にある
   - 定例会等の一覧: `parse-session-list-page.ts`
   - 会期のページ: `parse-session-page.ts`
   - 会期日程: `parse-schedule-page.ts`
   - 議案の一覧: `parse-bill-list-page.ts`
   - HTML の読み取り（見出し・表・リンク）: `html-outline.ts`
3. 保存した HTML を、必要な部分だけに切り詰めて `shared/utils/fixtures/` に足す。名前は `r<令和の年2けた><月2けた>-<種類>.html`（例: `r0811-governor.html`）。**請願者など、個人の名前と住所が残っていないことを確かめる**
4. その fixture で失敗するテストを先に書き（`parse-*.test.ts`。`readFixture("<名前>")` で読む）、規則を直す。前の形の fixture のテストも通ることを確かめる（古い会期を取り込み直すことがあるため）
5. `pnpm lint`・`pnpm typecheck`・`pnpm test` を通して PR を出す。テストから県のサイトにアクセスしない
6. デプロイされたら、管理画面の「取り込み」で「開会中の会期を読む」を押し、「取り込みの状態」から知らせが消えることを確かめる

- 取り込みが止まっている間に議決があったときは、直したあとの取り込みで「変更の候補」に出ます。いつもの採決の日の手順で反映します
- 直すまでに日がかかるときは、県議会のページを見て、管理画面で議案を手で直します

### 3.3 「実行中」のまま止まった実行

管理画面を開くと、「実行中」の記録について Workflow に状態を確かめ直し、終わっていれば記録を直します。それでも「止まっている可能性」と出るのは、Workflow がまだ動いている（再試行で待っている）と答えているときです。

- 次の取り込みは起動できます（30分より前に始まった実行は、起動を止めない）
- 数時間たっても変わらないときは、Cloudflare のダッシュボードのログで原因を見ます。記録だけを「失敗」にするときは、次の SQL を使います（`<id>` は記録の番号）
  ```bash
  node scripts/with-target.ts staging void db execute --remote "update assembly_site_import_runs set status = 'failed', finished_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), error_message = '止まっていたので、手で失敗にした' where id = <id> and status = 'running'"
  ```
  （ローカルの DB で確かめた。ステージングでは未確認）

## 4. 誤った内容を公開してしまったとき

内容の誤りは、[訂正の手順](./corrections-procedure.md)に従います。ここでは、仕組みの側でやることだけを書きます。

1. 重大な誤り（[訂正の手順 2](./corrections-procedure.md#2-流れ)）や、個人情報を載せてしまったとき（[訂正の手順 5](./corrections-procedure.md#5-個人情報を載せてしまったとき)）は、まず管理画面で議案（解説）を**非公開**に戻す。非公開にすると、その議案と会期のページのキャッシュも消える
2. 公開ページは、ほかの拠点のキャッシュに、決まった秒数まで古いまま残ることがある（`AGENTS.md` の「Void を使うときの注意」）。数分おいてから、別の回線（スマホの回線など）でも確かめる
3. 取り込みで入った値が誤っていたとき（県のサイトの読み違い）は、[3](#3-県議会サイトの形が変わって取得が壊れたとき)で読み取りを直す。同じ議案がまた誤って取り込まれないよう、直してから公開し直す
4. 多くの議案をまとめて壊してしまったときだけ、[1.2](#12-時刻を指定して戻す誤った-sql-や操作で中身を壊したとき)で DB を戻すことを考える（あとの書き込みも消えるので、運営者に確かめる）

## 5. 管理者がログインできなくなったとき

1. 入力を確かめる。メールアドレスは小文字で登録されている。パスワードを続けて間違えると、1分に5回までしか受け付けない（「続けて失敗したため、しばらく受け付けません」と出る）。1分おく。認証アプリのコードを続けて10回間違えると、その人の2要素認証はしばらく受け付けなくなる。15分ほどおくか、下の 3 で外す
2. ほかの管理者がログインできるかを確かめる。だれもログインできないなら、`/api/health` を見る（503 なら DB に届いていない。[0](#0-まずどこが壊れているかを見る)に戻る）

管理者には全員に2要素認証を求めています。仮のパスワードのままの人と、2要素認証を有効にしていない人は、ログインできても、アカウントの画面（`/admin/account`）で済ませるまで、ほかの画面を開くとアカウントの画面に戻され、管理者用の API は 403 になります。これは壊れているのではありません。画面の上の案内のとおりに、パスワードを変え、2要素認証を有効にします（スマホの認証アプリが要る）。

### 5.1 ほかの管理者がログインできるとき（ふつうはこちら）

管理画面の「管理者」（`/admin/users`）で、ほかの管理者が直します。どの操作も「操作の記録」に残ります。

3. **認証アプリの端末をなくした・機種を変えて消えた**（バックアップコードも手元にない）: 本人に電話や会って確かめてから、その人の行の「2要素認証を外す」を押す。本人は、パスワードだけでログインすると、アカウントの画面に移されるので、そこで2要素認証を設定し直す（設定し直すまで、ほかの画面は使えない）。バックアップコードが手元にあれば、ログインの画面の「認証アプリを使えないとき」から、それでログインできる（1つのコードは1回だけ）。そのあと、アカウントの画面の「端末を替える（設定し直す）」で、新しい端末に設定し直す
   - 古い端末がまだ手元にあって、機種を変えるだけのときは、ほかの管理者の手は要らない。本人が、古い端末のコードでログインし、アカウントの画面の「端末を替える（設定し直す）」で設定し直す
4. **パスワードを忘れた**: その人の行の「仮のパスワードを設定し直す」で、仮のパスワードを決める。仮のパスワードは、メールやチャットに残さず、会ったときや電話で伝える。本人は、仮のパスワード（と、2要素認証を有効にしていれば認証アプリのコード）でログインすると、アカウントの画面に移されるので、そこで自分のパスワードに変える（変えるまで、ほかの画面には入れない）。2要素認証を有効にしていなければ、続けて有効にする
5. **「この管理者は停止されています」と出る**: ほかの管理者が「再開する」を押す
6. **ログインできるのに「権限がない」（403）と出る**: その人の `role` が `admin` かを見る。管理者用の API だけが 403 になるときは、上のとおり、アカウントの画面で済ませることが残っていないか（`mustChangePassword` が 1、または `twoFactorEnabled` が 0 でないか）も見る
   ```bash
   node scripts/with-target.ts staging void db execute --remote "select email, role, banned, twoFactorEnabled, mustChangePassword from user"
   ```

### 5.2 だれもログインできないとき

管理者が1人だけで、その人が端末もパスワードも失った、などのとき。手元から DB を直します（運営者の手元に、Cloudflare にログインできる環境が要る）。

7. 新しい管理者を手元から作り、その人でログインして、5.1 の手順で直す。いちばん安全で、ほかの人の行に手を加えない。パスワードは実行したあとに聞かれる（12文字以上）
   ```bash
   pnpm admin:create --target staging --email <新しいメールアドレス> --name <表示名>
   ```
   作った管理者は、2要素認証を有効にしていない。ログインすると、アカウントの画面に移されるので、まずスマホの認証アプリで2要素認証を有効にする（有効にするまで、「管理者」の画面を開けない）。そのあと「管理者」の画面で、5.1 の手順で直す。直したあと、要らなければ、作った管理者を画面の「停止する」で止める
8. 同じメールアドレスで入り直したいときだけ、SQL で直す
   - 2要素認証を外す（本人は、パスワードだけでログインしたあと、アカウントの画面で2要素認証を設定し直す。設定し直すまで、ほかの画面は使えない）
     ```bash
     node scripts/with-target.ts staging void db execute --remote "delete from twoFactor where userId = (select id from user where email = '<メールアドレス>')"
     node scripts/with-target.ts staging void db execute --remote "update user set twoFactorEnabled = 0 where email = '<メールアドレス>'"
     ```
   - 停止を解く
     ```bash
     node scripts/with-target.ts staging void db execute --remote "update user set banned = 0, banReason = null, banExpires = null where email = '<メールアドレス>'"
     ```
   - パスワードを忘れたときは、その管理者の行を消して、`pnpm admin:create` で作り直す（その人のログインの記録 `account`・`session`・`twoFactor` も一緒に消える。「操作の記録」は名前が残る）
     ```bash
     node scripts/with-target.ts staging void db execute --remote "delete from user where email = '<メールアドレス>'"
     ```
   SQL で直したことは「操作の記録」に残らない。直した日時と内容を、運営者の連絡の場所に書いておく
9. Worker の secret の `BETTER_AUTH_SECRET` を入れ直すと、全員のログインが切れる（パスワードと2要素認証はそのまま使える）。入れ直したあとは、全員がログインし直す

## 6. LLM の費用と、AI の下書きが失敗するとき

LLM を使うのは、AI の解説の下書き（#34）だけです。

- **使った量:** 管理画面の「AI の下書き」（`/admin/ai-drafts`）に、今月の回数・トークン数・おおよその費用と、実行ごとの記録（だれが・いつ・モデル・入力／出力トークン・推論とキャッシュのトークン・費用の目安・かかった時間）が出る。費用は、記録したトークン数に単価（`app/src/features/ai/shared/data/ai-model-prices.ts`。出典と日付つき）を掛けた目安で、請求の額とは違うことがある。単価のないモデル（いまは OpenAI）は「不明」
- **請求の額:** Cloudflare AI Gateway のダッシュボード（リクエスト数・トークン数・費用）と、各社のコンソールで見る。Gateway のログには本文を残さない設定にしてある（`cf-aig-collect-log-payload: false`）。使いすぎを止めるには、各社のコンソールで使用量の上限を決める
- **知らせ:** まだ、上限に近いことの知らせはない。上限の値は運営者が決める。決まったら、`src/features/ai/` に「上限に近いか」を判断する純粋関数を置き、管理画面のトップの「取り込みの状態」と同じ形で知らせる
- **キーがない:** 解説の画面の「AI の下書き」に「設定されていない」と、足りない変数の名前が出て、起動できない。ほかの画面とデプロイには影響しない。入れ方は `AGENTS.md` の「secret」（`node scripts/with-target.ts <デプロイ先> void secret put <名前>`）。本番のキーを入れるのは、運営者に確かめてから
- **失敗したとき:** 記録の「失敗の理由」に、決まった文とエラーの種類だけが出る（本文は出さない）。
  - 「出力が長さの上限で途中で切れた」「出力が決まった形になっていなかった」「出力の検査で問題が見つかった（…）」: 資料を短くして、もう一度作る
  - 「LLM の呼び出しに失敗した（…、HTTP 401／403）」: キーか Gateway のトークンが違う。「HTTP 400」で Anthropic なら、`ANTHROPIC_WORKSPACE_ID` を確かめる。「HTTP 429／529」: 混んでいるか上限に当たった。時間をおく
  - 「処理が途中で止まった」「処理の状態を確かめられなかった」: Workflow が止まった。もう一度作る
- **重ねて請求されないこと:** LLM を呼んで保存するまでを Workflow の1つのステップにし、やり直さない（retries 0）。失敗したら、管理者がもう一度起動する。「作成中」のまま30分たった記録は、次に起動したときに失敗にする
- **出典の本文:** 下書きを作る間だけ `ai_draft_source_texts` に置き、終わったら（失敗しても）消す。残っていないかは次で見る（0 のはず。実行中のものがあれば、その分だけ）

  ```bash
  node scripts/with-target.ts staging void db execute --remote "select count(*) from ai_draft_source_texts"
  ```

## ステージングで通すときのコマンド

2026-12-11 に、次のコマンドをステージングで通しました。手順を変えたときは、もう一度通します。

```bash
cd app
# 0. 状態を見る
curl -sS -i https://mirai-gikai-shinshu-staging.code4matsumoto.workers.dev/api/health
node scripts/with-target.ts staging void project status
# 2. デプロイを戻し、もう一度いまの版に戻す
node scripts/with-target.ts staging void project rollback <前の版の ID> --platform cloudflare
node scripts/with-target.ts staging void project rollback <いまの版の ID> --platform cloudflare
# 1.2 時刻を指定して戻す（その時刻よりあとの書き込みが消える）
node scripts/with-target.ts staging void db restore --platform cloudflare --timestamp <数分前の時刻（+09:00 つき）>
# 出てきた「取り消すコマンド」で、元に戻す
node scripts/with-target.ts staging void db restore --platform cloudflare --bookmark=<出てきた目印>
# 3.1 失敗した取得の記録を見る
node scripts/with-target.ts staging void db execute --remote "select fetched_at, page_kind, outcome, error_kind, error_message, url from fetch_records where outcome != 'succeeded' order by fetched_at desc limit 20"
# 5. 試しの管理者を作って消す
pnpm admin:create --target staging --email recovery-test@example.com --name 復旧の確認
node scripts/with-target.ts staging void db execute --remote "delete from user where email = 'recovery-test@example.com'"
```

次のコマンドは、管理者の管理と2要素認証（#31）を入れたときに足したもので、まだステージングで通していません。デプロイしたあとに通します。

```bash
cd app
# 5. ログインの試行の回数の制限。誤ったパスワードで6回続けて送ると、6回目が 429 になる（1分に5回まで）
for i in 1 2 3 4 5 6; do
  curl -sS -o /dev/null -w "%{http_code}\n" -X POST \
    https://mirai-gikai-shinshu-staging.code4matsumoto.workers.dev/api/auth/sign-in/email \
    -H 'content-type: application/json' \
    -H 'origin: https://mirai-gikai-shinshu-staging.code4matsumoto.workers.dev' \
    -d '{"email":"recovery-test@example.com","password":"wrong-password-for-check"}'
done
# 回数は DB に数えている（Worker の拠点が変わっても同じ数になる）
node scripts/with-target.ts staging void db execute --remote "select key, count, lastRequest from rateLimit"
# 5.2 SQL で2要素認証を外す・停止を解く（試しの管理者で）
node scripts/with-target.ts staging void db execute --remote "update user set twoFactorEnabled = 0 where email = 'recovery-test@example.com'"
node scripts/with-target.ts staging void db execute --remote "update user set banned = 0, banReason = null, banExpires = null where email = 'recovery-test@example.com'"
```
