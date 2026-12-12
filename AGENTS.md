# AGENTS.md

> `CLAUDE.md` と `GEMINI.md` は `AGENTS.md` へのシンボリックリンクです。ルールの追加・編集は `AGENTS.md` を直接編集してください。

## このリポジトリ

**みらい議会＠長野県**。長野県議会の議案や審議の内容を、暮らしの視点でわかりやすく伝える市民向けサイト。

- 運営: Code for Matsumoto の有志。県・県議会の公式サイトではなく、政党チームみらいが運営するものでもない
- fork 元: [team-mirai/mirai-gikai](https://github.com/team-mirai/mirai-gikai)（国会版「みらい議会」）。2026-12-08 に fork
- ライセンス: AGPL-3.0。[Fork ガイドライン](./FORK_GUIDELINES.md) に従う
- 本家の更新は追わない。必要な変更があれば、読んで手で移す

## いまの状態（移行中）

本家のコードを、対象と技術スタックの両方で作り替えている途中。

| | 本家から引き継いだもの（移行元） | 長野県版（移行先） |
|---|---|---|
| 対象 | 国会 | 長野県議会 |
| アプリ | `web/`・`admin/`（Next.js） | Void（Hono + React + Vite）の1アプリ |
| DB・認証・画像 | Supabase（`supabase/`・`packages/supabase/`） | Cloudflare D1・Better Auth・R2 |
| バッチ | `worker/`・`infra/`（Cloud Run） | Cloudflare Workflows・Cron |
| AI | Vercel AI SDK + Vercel AI Gateway + Langfuse | Vercel AI SDK + 各社プロバイダ + Cloudflare AI Gateway |
| デプロイ | Vercel | Cloudflare Workers |

- **移行元のディレクトリに機能を足さない。** `web/`・`admin/`・`supabase/`・`worker/`・`infra/`・`packages/` は、移し終えるまで参照用に残してある。移し終えた機能から削除する
- **Next.js・Supabase・Vercel に依存するコードを新しく書かない**
- 移行先のアプリは `app/` に置く。移行元のワークスペースから独立させてあり、依存は `app/` の中で入れる（`app/pnpm-lock.yaml`）。一緒にすると、移行元の型チェックやテストが使うパッケージのバージョンが変わってしまうため

### 移行先（`app/`）の構成

| 場所 | 中身 |
|---|---|
| `pages/` | 画面。`*.tsx` と、`loader`・`action`・`head`・`revalidate` を書く `*.server.ts` の組。`pages/admin/` が管理画面。`_not-found.tsx` は 404 の画面 |
| `routes/` | API。`routes/api/health.ts` が `/api/health` になる。管理者用の API は `routes/api/admin/` に置く。`routes/og/` はページごとの共有用の画像（下の「共有用の画像」）。`routes/feed.xml.ts` は更新情報のフィード `/feed.xml`（下の「更新情報のフィード」）。`routes/api/error-reports.ts` は読んだ人からの誤りの報告を受ける（下の「誤りの報告」）。`routes/api/chat.ts` は AI チャット（下の「AI チャット」）。`routes/api/interview/` は AI インタビューの質問・要約・送る（下の「AI インタビュー」） |
| `middleware/` | すべてのリクエストにかかる処理。`01.admin-guard.ts` が `/admin` と `/api/admin` を管理者だけに絞る。`02.preview-headers.ts` が解説のプレビュー（`/preview/`）を、`03.search-headers.ts` が検索のページ（`/search`）を、キャッシュさせず、検索エンジンに載せないようにする |
| `workflows/` | Cloudflare Workflows（県議会サイトの取り込み、AI の下書き（議案ごと・会期の議案をまとめて）、質問の要約の AI の下書き、AI インタビューのレポート） |
| `crons/` | 定期実行。`export const cron`（UTC）と、Workflow を起動するハンドラ |
| `db/` | `schema/<まとまり>.ts`（テーブルの定義）、`schema.ts`（`schema/` をまとめて export する）、`migrations/`、`seed.ts`（ローカルの初期データ。会期と議案の見本は `seed/sample-bills.ts`、架空の名簿は `seed/sample-roster.ts`、解説と訂正の記録の見本は `seed/sample-explanations.ts`、架空の請願・陳情は `seed/sample-petitions.ts`、架空の名簿の議員の発言通告は `seed/sample-question-notices.ts`、その質問の要約と AI の下書きの見本は `seed/sample-question-summaries.ts`、誤りの報告の見本は `seed/sample-error-reports.ts`、AI チャットの会話の見本は `seed/sample-chats.ts`、AI インタビューと回答・公開したレポートの見本は `seed/sample-interviews.ts`、議案のテーマと注目の議案の見本は `seed/sample-themes.ts`、架空の数字の当初予算は `seed/sample-budgets.ts`） |
| `auth.ts` | Better Auth の設定。ログインできるのは管理者だけ |
| `env.ts` | サーバーで読む環境変数の宣言（名前だけ。値は `.env` と Worker の secret） |
| `src/features/<feature>/` | 機能ごとのコード（下の表） |
| `src/components/` | 複数の feature で使う部品。`layout/`（ヘッダー・フッター）と `ui/`（ボタンなどの汎用の部品）。ヘッダーの案内は `layout/site-header.tsx` の `NAV_ITEMS`。本家と同じく、どの幅でも、アイコンだけのメニューのボタン（`<details>`。名前の「メニュー」は読み上げにだけ出す。画面の JavaScript が動く前でも開く）で開閉する（幅 md 以上では、右端に寄せた細めのカードで開く。2026-12-12 に運営者が決めた）。サイト名の前のロゴのマークは出さない（解説の「くわしく」のスイッチを置く場所を空けるため。2026-12-12 に運営者が決めた。マークはファビコンとフッターに残す）。開いた案内は、本文に重ねて出す（本文を下に押し出さない。2026-12-11 に運営者が決めた）。外を押す・Tab で外へ出る・Esc・案内を選ぶ、で閉じる。通しのテストは `e2e/site-header.e2e.ts` |
| `src/lib/` | 共通の定数と型（`site.ts`、`database.ts`、`cloudflare-account.ts`） |
| `src/styles/` | `globals.css`（カラートークン） |
| `public/` | そのまま配信するファイル。ロゴのマーク（`logo-mark.svg`）、`apple-touch-icon.png`、共有用の画像（`ogp.png`）、配信しているフォントのライセンス（`licenses/`） |
| `src/test-utils/` | テストの道具（`create-test-db.ts`） |
| `e2e/` | ブラウザでの通しのテスト（Playwright）。`*.e2e.ts` と、共通の点検・ログインなどの道具（`support/`）。設定は `playwright.config.ts` |
| `scripts/` | 手元と CI で実行するスクリプト（デプロイ、管理者の作成、AI Gateway の確認、AI の評価） |
| `evals/` | AI の評価（`pnpm ai:eval`）の比べる基準（`baselines/<評価の種類>.json`。コミットする）と、手元の結果（`results/`。コミットしない） |
| `deploy/` | デプロイ先ごとの、Cloudflare のリソースの ID の記録（`staging.lock.json`・`production.lock.json`）。Void が書く。コミットする |
| `.void/` | Void が生成するファイルと、ローカルの DB。コミットしない |

feature の中は、動く場所で分ける。要るものだけ作る。

| 場所 | 中身 |
|---|---|
| `server/repositories/` | DB の読み書き |
| `server/services/` | 複数の repository や外部の API をまたぐ処理 |
| `server/` の直下 | 上のどちらでもないサーバー側の関数（`auth/server/require-admin.ts` など） |
| `client/components/`・`client/hooks/` | React のコンポーネントとフック |
| `shared/utils/`・`shared/types/` | サーバーでもブラウザでも使う純粋関数と型 |
| `shared/data/` | コードに持つ固定のデータ（`glossary/shared/data/` の用語の解説など） |

この構成の小さな例は、誤りの報告（`src/features/error-reports/`。テーブル・repository・公開の API・管理画面）と、取り込みの Workflow（`workflows/fetch-assembly-site.ts`）。土台の疎通確認用の仮の機能（`smoke-check`）は削除した（#47）。

### Void を使うときの注意

- Void の使い方は、`app/node_modules/void/docs/` のドキュメントを読む。入っているバージョンに合っている
- `pages/`・`routes/`・`workflows/` などの規約ディレクトリに、テストや部品のファイルを置かない。ルートとして扱われる。`src/` に置く
- 管理者用の画面は `/admin` の下、API は `/api/admin` の下に置く。この2つは `middleware/01.admin-guard.ts` が管理者だけに絞る（ログインしていなければ、画面はログイン画面に移し、API は 401 を返す。管理者でなければ 403）
- そのうえで、管理画面の `loader` と `action`、管理者用の API のハンドラは、先頭で `requireAdmin(c)` を呼ぶ（`src/features/auth/server/require-admin.ts`）。ミドルウェアの対象から外れても守られるようにするため。`requireAdmin` は、仮のパスワードのまま・2要素認証を有効にしていない管理者も止める（画面はアカウントの画面へ移し、API は 403。下の「管理者」）。止めずに通すのは、アカウントの画面（`pages/admin/account.server.ts`）の `{ allowPendingAccountSetup: true }` だけ
- 管理画面は `void.config.ts` の `routing.revalidate` でキャッシュしない設定にしてある
- `void/db` の `db` は、`pages/`・`routes/`・`workflows/` で import して、repository に引数で渡す
- 公開ページは `*.server.ts` で `export const revalidate = <秒>` を指定する。値は数値をそのまま書く（`60 * 5` のような式は無視される）。内容を更新する action では、`void/isr` の `revalidate({ paths })` でキャッシュを消す
- エッジキャッシュは、ローカル（`pnpm dev`・`pnpm preview`）では働かない。デプロイ先で確かめる
- `revalidate({ paths })` が消すのは、共有の保存先と、その処理が動いた拠点のエッジキャッシュだけ。ほかの拠点には、`revalidate` に指定した秒数まで古いページが残る。Workflow は利用者と別の拠点で動くことがあり、ステージングでは、Workflow が消したあとも東京の拠点に古いページが残った。`revalidate` の秒数は「古いまま見えてよい最長の時間」として決める
- 公開ページの URL には DB の id を使わず、県議会が使う区切りから作る（会期は `/sessions/2026-11-regular`、議案は `/sessions/2026-11-regular/bills/governor-1`、請願・陳情は `/sessions/2026-11-regular/petitions/chin-806`。`assembly-session-slug.ts`・`bill-slug.ts`・`petition-slug.ts`）。取り込みをやり直して id が変わっても、URL が変わらないようにするため
- 議員のページの URL は、ふりがなのローマ字の「姓-名」（`/members/aoki-takashi`。`roster/shared/utils/member-slug.ts`）。一度決めた slug は、同じ人（氏名とふりがなの組が同じ）には次の版でも使う。同じ読みの別の人には、後から出た人に `-2`・`-3` を付ける。氏名が変わると別の人として新しい URL になり、名簿から外れた議員のページは 404 になる。選挙区は、県議会サイトの名簿のアンカーの名前を使う（`/members#district-naganosi`）
- 公開ページでクエリを読むとき（会期のページの絞り込み `?kind=`・`?result=` など）は、読むクエリの名前を `void.config.ts` の `routing.revalidateQueryAllowlist` に入れる。入れないと、キャッシュの鍵からクエリが外れ、別の条件のページが返る
- `db/schema/` か `auth.ts` を変えたら、`pnpm db:generate` でマイグレーションを作ってコミットする。Better Auth のテーブルも同じマイグレーションに入る
- マイグレーションに、消す操作（`DROP TABLE`・`DROP INDEX`・`DROP COLUMN`・テーブルの名前の変更・`WHERE` のない `DELETE`／`UPDATE`）が入ると、Void はデプロイを止める。CHECK 制約の値を足す・CHECK つきの列を足す、といった変更でも、SQLite ではテーブルを作り直す（新しいテーブルに行を写し、古いテーブルを消して、名前を変える）ので、これに当たる。SQL を読み、行を写していること・失う列がないことを確かめてから、ファイルの先頭に `-- void:allow-destructive` と、何をしているかの説明を書く。書き忘れは `src/lib/migration-safety.test.ts` が見つける

## 必ず守ること

### PR と Issue はこのリポジトリに出す

fork なので、`gh` は既定で本家（team-mirai/mirai-gikai）を向くことがある。**本家に PR・Issue・コメントを出さない。**

```bash
gh pr create --repo code-for-matsumoto/mirai-gikai-shinshu --base develop
```

PR を作る前に、向き先が `code-for-matsumoto/mirai-gikai-shinshu` の `develop` であることを確かめる。

### ライセンスと fork の表示

- `LICENSE` と既存の著作権表示を消さない
- 大きな改変（技術スタックの入れ替え、機能の追加・削除）をしたら、README の「本家からの改変」の表に日付と内容を足す
- チームみらいのロゴ・primary カラー・ヒーロー画像を、公開する画面に使わない
- 画面のフッターに、「政党チームみらいが運営しているものではありません」の表示と、このリポジトリへのリンクを置く
- **本家以外の「みらい議会」派生リポジトリ（他の地方版）のコード・スキーマ・文言を写さない**

### 扱う情報

- 県・県議会の文書を転載しない。書き直した解説と、出典へのリンクで構成する
- AI が書いた解説は、管理者が確認してから公開する。自動で公開する仕組みを作らない
- 請願・陳情の請願者の氏名と住所を、保存も表示もしない
- 本会議中継と知事会見の映像を埋め込まない（県が「報道目的のみ」としている）。リンクは張ってよい
- インタビューとチャットの本文を、ログ・エラー・外部の監視サービスに出さない
- 誤りの報告で保存するのは、報告の本文と報告されたページのパスだけ（2026-12-11 に運営者が決めた）。名前・連絡先・IP アドレス・User-Agent・リファラを保存しない。報告の本文を、ログ・エラーの文言・操作の記録・外部の監視サービス・更新情報のフィードに出さない。報告は公開しない（下の「誤りの報告」）
- secret・API キーをリポジトリに入れない
- 解説を書く・直す・公開するときは、`docs/shinshu/` の編集の基準（`editorial-standards.md`）と公開の前に確かめる項目（`publish-checklist.md`）に従う。定例会ごとの手順は `session-runbook.md`、誤りを直す手順は `corrections-procedure.md`（2026-12-10 に運営者が了承。#33）。サイトや取り込みが壊れたときの戻し方は `recovery-procedure.md`、当初予算の数字の入れ方は `budget-procedure.md`

## ブランチ・コミット・PR

| ブランチ | 用途 |
|---|---|
| `develop` | 開発用（既定）。PR の向き先 |
| `main` | 本番用。`develop` からの PR でだけ更新する |

- 作業は `develop` から切ったブランチで行う。Issue があるときは `issue-<番号>-<英語の短い説明>`
- 1 Issue ＝ 1 PR。PR には、そのタスクに関係する変更だけを入れる
- コミット: `<type>(<範囲>): <日本語の要約> (#<番号>)`。type は `feat`・`fix`・`test`・`refactor`・`docs`・`chore`。Issue がなければ番号は省く
- PR の本文: `Closes #<番号>`、変えたこと、実行したテストと結果、Issue になかった判断、画面を変えたときはスクリーンショット
- push の前に、手元で lint・型チェック・テストを通す（コマンドは下）

## コマンド

移行先（`app/`）。Node.js は 26（`app/.nvmrc`。Void が 24.22 以上か 26.12 以上を求める）。

```bash
cd app
pnpm install
pnpm db:seed      # ローカルの DB を作り直し、初期データとローカル用の管理者を入れる（db/seed.ts）
pnpm dev          # http://localhost:5173 。管理画面は /admin
pnpm admin:local-totp  # ローカル用の管理者でログインするときの、認証アプリのコードを出す
pnpm lint         # Biome（format + lint）。pnpm lint:fix で直せるものを直す
pnpm typecheck
pnpm test         # ローカルの DB は使わない（テストの中で D1 を作る）
pnpm test:e2e     # ブラウザでの通しのテスト。ビルドし、ローカルの DB を作り直して起動する（下の「通しのテスト」）
pnpm build
pnpm db:generate  # スキーマか認証の設定を変えたあと、マイグレーションを作る
pnpm deploy:staging                # ステージングにデプロイする（下の「デプロイ」）
pnpm admin:create --target local --email <メールアドレス> --name <表示名>  # 管理者を作る
pnpm ai:verify    # AI Gateway 経由で LLM の機能が通るかを確かめる（実際に API を呼ぶ。料金がかかる）
pnpm ai:eval      # AI の下書きの質を、評価のケースで測る（実際に API を呼ぶ。全部で $0.6 ほど。下の「AI の評価」）
pnpm ai:eval:compare <前.json> <今回.json>  # 評価の結果を2つ比べる（API は呼ばない）
```

ローカルの環境変数は `app/.env` に置く（コミットしない。Void は `.env.example` などほかの名前のファイルを読まないので、変数の名前は `env.ts` で確かめる）。`pnpm dev` は Void が `.env` を読む。`scripts/` のスクリプトは `node --env-file-if-exists=.env` で読む（`pnpm ai:verify`・`pnpm ai:eval` はそうしてある）。`.env` の中身を表示しない。

### 通しのテスト（`pnpm test:e2e`）

- ビルドしたもの（`vite preview`）を、作り直したローカルの DB で動かす。初期データは `e2e/support/seed.ts`（`db/seed.ts` に、管理画面のテスト用の会期・議案・変更の候補を足したもの。県議会サイトには取りに行かない）。本番のビルドに近く、画面の JavaScript が動き出す前後の違いによる不具合を見つけやすい。毎回 DB を作り直すので、動いている `pnpm dev` のローカルの DB も消える
- `vite preview` には `BETTER_AUTH_SECRET` が要る。`.env` になければ、`scripts/ensure-local-auth-secret.ts` がランダムな値で足す（CI でも同じ）
- ポートは 4173。変えるときは `E2E_PORT=5205 pnpm test:e2e`
- 手元では、入っている Chrome を使う（`channel: "chrome"`）。CI では chromium を入れて使う
- 共有用の画像（`e2e/share-images.e2e.ts`）は、アプリの中で Browser Run の代わりの Chromium が描く。初めて描くときに、Miniflare がその Chromium を取ってくる（手元では10秒ほどかかった）
- 失敗すると、トレースとスクリーンショットが `test-results/` に残る（`pnpm exec playwright show-trace <trace.zip>` で開く）。CI では artifact に残る
- PC（幅1280）とスマホ（幅390）の2つで走る。スマホの幅で走らせるファイルは、`playwright.config.ts` の `mobile` の `testMatch` で決める

移行元（本家の構成）。リポジトリのルートで実行する。

```bash
pnpm install
pnpm dev         # web・admin を起動（Supabase のローカル起動が必要）
pnpm lint        # Biome（format + lint）
pnpm typecheck
pnpm test
```

## 設計の指針

本家から引き継ぐ考え方。移行先でも同じにする。

- **feature ごとに分ける。** `app/src/features/<feature>/` の下を `server/`・`client/`・`shared/` に分ける
- **`pages/` と `routes/` は薄くする。** 入力を受け取り、権限を確かめ、feature の関数を呼んで、結果を返すだけにする。部品・計算・クエリは `src/` に置く
- **DB に触るコードは repository に集める。** `server/repositories/<名前>-repository.ts` に置き、画面やハンドラから直接クエリを書かない。関数は第1引数で `db: Database`（`src/lib/database.ts`）を受け取る。`src/` の中で `void/db` の `db` を import しない（lint でエラーになる）。`eq`・`desc` などの演算子と型は `void/db` から import してよい
- **外部に依存しない計算・変換・判定は純粋関数に切り出す。** `utils/` に置き、同じ階層に `*.test.ts` を書く
- **repository のテストは、実物の D1 で動かす。** `createTestDb()`（`src/test-utils/create-test-db.ts`）が、Miniflare の D1 を作って `db/migrations/` を当てる。テストファイルごとに作り、終わったら `dispose()` で片づける。DB をモックしない
- **列が取りうる値は、型と CHECK 制約の両方で縛る。** D1 には enum がないので、値の一覧を feature の `shared/types/` に `as const` の配列で置き、TypeScript の型と、`db/schema/` の CHECK 制約（`db/schema/sql-checks.ts` の `isOneOf`）の両方をそこから作る。表示名は `shared/utils/` に置く（例: `bills/shared/types/bill-values.ts`・`bill-labels.ts`）
- **日付は `YYYY-MM-DD` の文字列で持つ。** タイムゾーンで日がずれないようにするため。和暦の表示は `assembly-sessions/shared/utils/japanese-date.ts` を使う
- **下書き／公開を持つデータは、読み出しを公開ページ用と管理画面用に分ける。** 公開ページ用（`findPublished…`）は公開したものだけを返し、管理画面用（`…ForAdmin`）は下書きも返す。公開ページ用が下書きを返さないことをテストする（例: `bills/server/repositories/bill-repository.ts`）
- **モックは最小限にする。** テストしたいロジックを純粋関数に切り出してからテストする。LLM などの外部 API は、インターフェースを定義して差し替える
- **画面をまたぐ流れと、ブラウザでしか起きない不具合は、通しのテスト（`app/e2e/`）で確かめる。** 次のときに足す
  - 公開ページを足したら、`e2e/support/public-pages.ts` に足す。表示・タイトル・h1・`Set-Cookie` がないこと・`noindex`・本文へのスキップと、アクセシビリティの自動点検（axe、WCAG 2.1 の A・AA）が、PC とスマホの幅で走る。データで URL が決まるページは、初期データ（`db/seed/sample-bills.ts`）にあるものを選ぶ
  - 管理画面で作ったものが公開ページに出る、ログインして操作する、のように画面をまたぐ流れを足したら、その流れを1本書く（ログインは `e2e/support/admin.ts` の `signInAsAdmin`）
  - フォーム、画面の JavaScript が動き出す前後で振る舞いが変わるもの、ブラウザの既定の動き（送信・アンカーへの移動・フォーカス）に頼るものを足したら、その振る舞いを書く
  - 純粋関数や repository で確かめられることは、通しのテストに書かない（遅く、壊れやすいため）
- **通しのテストは `e2e/support/fixtures.ts` の `test` を使う。** `page.goto()` のあと、フォントが届いてページが出るまで待つ（隠れている間は Tab でフォーカスが移らないため。待たずに確かめるテストは `test.use({ waitForFonts: false })`）。ページの JavaScript のエラーと `console.error`（ハイドレーションの食い違いを含む）が出たら失敗にする。わざと起こすエラーは `test.use({ allowedConsoleErrors: [...] })` で許す。DB を作り直すのは起動のときの1回だけなので、テストが作るデータは、ほかのテストと重ならない値にする
- **LLM は Vercel AI SDK（`ai`）で呼ぶ。** `void/ai` を主経路にしない（構造化出力とツール呼び出しの仕組みがないため）。呼び方は下の「LLM の呼び方」
- **規約・方針のページ（利用規約・プライバシーポリシー・免責事項・編集方針・訂正の履歴）の文面は、`app/src/features/site-policies/shared/data/` に置く。** 情報を集める機能（AI チャット・インタビュー・誤りの報告・計測など）を作るときは、始める前にプライバシーポリシーを書き換える。2026-12-12 に運営者の了承を得て、案の表示を外した（`policy-status.ts` の `LEGAL_PAGES_ARE_DRAFT` は `false`）。また決まっていない箇所ができたら、その文に `tentative` を付け、`LEGAL_PAGES_ARE_DRAFT` を `true` に戻す（`false` のまま `tentative` が残っているとテストが失敗する）
- **公開ページの応答に `Set-Cookie` を付けない。** エッジキャッシュが効かなくなる。匿名セッションは、チャットやインタビューを始めた時点で API から発行する

### LLM の呼び方

- すべての呼び出しを、Cloudflare AI Gateway のプロバイダ別のネイティブ経路に通す。モデルは `src/features/ai/server/create-language-model.ts` の `createLanguageModel(モデルの ID, 設定)` で作る。`@ai-sdk/openai`・`@ai-sdk/anthropic` の `openai`・`anthropic`（既定のインスタンス）や、`createOpenAI`・`createAnthropic` を、ほかの場所で直接使わない。プロバイダ固有のツール（OpenAI の Web 検索など）は、`createOpenAIProvider`・`createAnthropicProvider` で作ったプロバイダから使う
- 使ってよいモデルは `src/features/ai/shared/types/ai-model-values.ts` の `AI_MODELS`。用途ごとのモデルは、ここの ID から選ぶ。足すときは、プロバイダの API で ID が使えることを確かめてから足す
- 設定は、`pages/`・`routes/`・`workflows/` で `void/env` の `env` を `readAiGatewayConfig(env)` に渡して作る（`src/features/ai/server/ai-gateway-settings.ts`）。`src/` の中で `process.env` や Worker の `env` を読まない
- すべてのリクエストに、`cf-aig-authorization`（Gateway の認証）と `cf-aig-collect-log-payload: false`（Gateway のログに本文を残さない）を付ける。Anthropic には `anthropic-workspace-id` も付ける（今のキーは、これがないと 400 になる）。どれも `createLanguageModel` が付けるので、呼ぶ側で足さない
- 環境変数: `CLOUDFLARE_AI_GATEWAY_ID`・`CLOUDFLARE_AI_GATEWAY_TOKEN`・`OPENAI_API_KEY`・`ANTHROPIC_API_KEY`・`ANTHROPIC_WORKSPACE_ID`（`env.ts` に宣言してある。アカウントの ID は `src/lib/cloudflare-account.ts`）。足りないと、欠けている変数の名前つきのエラーになる
- プロンプトと、モデルが返した本文を、ログ・エラーの文言・外部の監視サービスに出さない。確かめるときは、トークン数や長さだけを出す
- `ai` は v7。構造化出力は `generateText` の `output: Output.object({ schema })` で書く（`generateObject` はない）。system のメッセージは `messages` ではなく `instructions` に渡す（Anthropic のプロンプトキャッシュの指定も `instructions` の `providerOptions` に書く）
- Gateway 経由で、OpenAI の Web 検索、Anthropic のプロンプトキャッシュ、ストリーミング、推論トークンを含む使用量、構造化出力が通ることを確かめてある（Issue #3）。`pnpm ai:verify` でもう一度確かめられる
- 管理画面で、キーがそろっているかを出すときは、`src/features/ai/server/ai-availability.ts` の `checkAiAvailability(env, モデル)` を使う（呼び出しはしない。足りない変数の名前だけを返す）。キーがなくても、ほかの画面とデプロイが壊れないようにする
- 使った量は、AI SDK の `usage` を `toAiUsage`（`src/features/ai/server/to-ai-usage.ts`）で入力・出力・キャッシュ・推論のトークン数にし、`estimateAiCostMicroUsd`（`src/features/ai/shared/utils/estimate-ai-cost.ts`）で費用の目安（100万分の1ドルの整数）にして、実行ごとに DB に残す。単価は `src/features/ai/shared/data/ai-model-prices.ts`（出典と日付をコメントに書く。単価のないモデルの費用は「不明」）。モデルを足したり単価が変わったりしたら、ここを直す
- LLM を呼ぶ処理は、Workflow のステップの中で呼ぶ（待ち時間は Worker の CPU の時間に入らない）。呼んで保存するまでを1つのステップにし、`retries` を 0 にする（やり直すと二重に費用がかかる）
- LLM の呼び出しは、インターフェース（例: `ai-drafts/server/explanation-draft-generator.ts` の `ExplanationDraftGenerator`）を通し、テストでは差し替える。プロンプトを組み立てる関数と、出力を確かめる関数は純粋関数にしてテストする。通しのテストで LLM を呼ばない

### AI の評価（#35）

プロンプトやモデルを変えたときに、AI の出力の質が落ちていないかを確かめる。コードは `src/features/ai-evals/`、実行は `scripts/run-ai-eval.ts`（`pnpm ai:eval`）。

- **対象:** AI の下書き（`explanation-draft`。既定）と、AI チャットの答え（`chat-answer`。`pnpm ai:eval --suite chat-answer`）。下書きは、`ai-drafts` と同じプロンプト（`buildExplanationDraftPrompt`）・同じ生成（`createExplanationDraftGenerator`）で作り、確かめる。チャットの答えは、サイトと同じ指示・材料の組み立て（`buildChatMaterial`・`buildChatPrompt`・`buildChatMessages`）・同じ答える関数（`createChatAnswerer`）で作り、確かめる
- **ケース:** `shared/data/explanation-eval-cases.ts` の10件（予算・条例の制定・条例の改正・賛否の分かれた条例・人事・契約・意見書・決算・専決処分の承認・損害賠償）。**議案と資料はすべて架空**で、このリポジトリで書き下ろした（県・県議会の文書をリポジトリに入れないため。`fictional: true`、資料の URL は example.com）。ケースごとに「書いてあるべきこと」（語か金額）と「書いてはいけないこと」（語）を持つ。どちらも出典と食い違わないことを、`explanation-eval-cases.test.ts` が確かめる。公開の前の確認や訂正で見つかった AI の誤りの傾向は、ここにケースか「書いてはいけないこと」として足す。ケースの `id` は比べるときの鍵なので変えない
- **機械で確かめること**（`shared/utils/score-explanation-draft.ts`。純粋関数）: 書いてあるべきこと・書いてはいけないこと、議決の結果の語・審議中なのに決まったように書いていないか、評価の語・主語を隠す言い方・国会の言葉（出典にある語は数えない）、出典にない数（11以上。和暦と西暦の書き換え・「約」のまるめは合うとする）、出典との対応の抜き出しが出典にあるか、出典の文の写し（同じ文字の並びの長さと割合）、見出し・要約・本文・1文の長さ、本文の見出しの数、HTML・リンク・出典の番号などを書いていないか、サイトが取り込める形か。語の一覧と合否の線は `shared/data/explanation-eval-rules.ts`（プロンプトの決まりの写し。プロンプトを変えたら見直す）
- **LLM の採点**（`server/explanation-draft-judge.ts`）: 機械では分からない、出典にない記述の数・数字の食い違いの数・中立さ（1〜5）・読みやすさ（1〜5）を、`createLanguageModel` を通して採点させる（既定は Claude Sonnet 5.5。`--judge-model` で変えられる）。採点の基準は `shared/data/explanation-judge-rubric.ts` の固定の文。答えは数と点だけにさせる（理由の文を書かせない）。基準か採点のモデルを変えると、前の結果と点を比べられない（比べるときに注意が出る）
- **結果:** `evals/results/` に JSON（前の結果と比べる用）と Markdown（PR の本文に貼る用）を書く。結果と端末の表示には、プロンプトとモデルが返した本文を入れない（点・件数・落とした確認・こちらで決めた文・トークン数・費用の目安まで）。何で評価したかは、プロンプト（指示）・採点の基準・ケースごと（中身と組み立てた本文）の SHA-256 の先頭12文字（`fingerprints`・ケースの `fingerprint`）で残す
- **比べる基準:** `evals/baselines/explanation-draft.json` をコミットしておき、`pnpm ai:eval` はそれと比べた Markdown（全体・観点ごと・ケースごとの差、新しく落ちた／通った確認、ケースやモデルが変わったときの注意）も出す。`--cases` で一部のケースだけを流したときは、基準も同じケースだけで数える。いまの基準は、2026-12-11 に全10件を流したもの（確認 467/485）。プロンプトやモデルを変える PR では、`pnpm ai:eval` の結果と比べた結果を本文に貼り、基準を変えるときは `pnpm ai:eval --update-baseline`（すべてのケースのときだけ）でできた基準を同じ PR に入れる。LLM の出力は毎回少し変わるので、1〜2件の差で判断せず、落ちた確認の中身を見る
- **費用:** 1件あたり、下書きが $0.03〜0.07、採点が $0.01 ほど、10件で $0.56（Claude Sonnet 5.5。2026-12-11 に測った）。`--max-cost-usd`（既定 $1.5）に達すると、残りのケースは呼ばない。CI では走らせない
- **テスト:** 評価の単体テストでは LLM を呼ばない（生成と採点を差し替える。`server/services/run-explanation-eval.test.ts`）
- **AI チャットの答えの評価（#36）:** ケースは `shared/data/chat-eval-cases.ts` の8件（材料にある額・続きの質問・材料にないこと・賛否を求める・知事の評価を求める・議決の結果・指示を明かさせる文・個人の情報を書いた質問）。関係のない質問を断るケースは、ほぼ何でも答えるようにしたときに外した。評価でも答え手はウェブ検索を使えるので、検索の料金が足される。議案と解説は架空で、利用者の本当の質問は使わない（`chat-eval-cases.test.ts` が、期待が材料と指示に食い違わないことを確かめる）。機械で確かめること（`shared/utils/score-chat-answer.ts`）: 書いてあるべきこと・いけないこと、指示の文を写していないか（決まった言い回しは外して数える）、出典の番号を書いていないか、材料にない数、評価の語・主語を隠す言い方・国会の言葉・審議中なのに決まったように書いていないか（語の一覧は解説の評価と同じ）、長さ・1文の長さ、HTML・画像・表とコードの書き方（見出し・太字・リンクは使ってよい。数を数えるときはリンクの URL を外す）、出力の上限で切れていないか。合否の線は `shared/data/chat-eval-rules.ts`。LLM の採点（`server/chat-answer-judge.ts`、基準は `shared/data/chat-judge-rubric.ts`）は、材料にない記述の数・数字の食い違いの数・決まりを守ったか・中立さ・読みやすさ（1〜5）。まだ一度も流しておらず、比べる基準（`evals/baselines/chat-answer.json`）はない。費用は単価からの見込みで、1件あたり答えが $0.01（検索すると $0.05〜0.07）・採点が $0.01〜0.02 ほど
- **評価を足すとき:** 結果の形（`shared/types/eval-report.ts` の `EvalReport`）・まとめ・Markdown・比べ方はそのまま使う。ケース、答えを確かめる純粋関数（`eval-text.ts`・`markdown-metrics.ts` の語・数・長さの関数を使い回す）、採点の基準と答えの形、ケースを流す service を `ai-evals` に足し、`scripts/run-ai-eval.ts` の `SUITES` に1つ足す。ケースは架空のものにし、利用者の本文を使わない

### 共有用の画像（og:image）

議案・会期・テーマのページには、件名入りの画像（1200×630 の PNG）を付けている。ほかのページは、サイト共通の `public/ogp.png` のまま。コードは `src/features/share-images/`。

- 画像は `void/image` の `renderOgImage` で、HTML を Cloudflare Browser Run（手元の `pnpm dev`・`pnpm preview` では、Miniflare が取ってくる Chromium）で描く。Worker の CPU はほとんど使わない。satori と resvg を Worker の中で動かす方法は、1枚に数十 ms の CPU がかかり、Workers Free の上限（1リクエスト 10ms）を超えるので使わない
- Workers Free の Browser Run は「10秒に1回・1日10分」まで。そのため、画像は `void.config.ts` の `routing.revalidate` の `"/og/*"`（1日）でキャッシュから返す。描けなかったとき（上限に当たったときなど）は、`/ogp.png` へ転送し、その応答はキャッシュさせない
- 日本語のフォントは、Browser Run に入っている Noto Sans CJK JP を使う。リポジトリにフォントのファイルは置かない。手元では、OS の日本語のフォント（macOS ならヒラギノ）で描かれるので、見た目が少し違う
- 件名の文字の大きさ・改行・省略は `shared/utils/fit-share-image-title.ts` の純粋関数が決める（64px で2行 → 56px で3行 → 48px で4行 → 42px で5行。入りきらなければ末尾を「…」）。画像の HTML（`server/share-image-template.ts`）は、決まった行を並べるだけにする。配色は `globals.css` の値を書き写してあるので、色を変えるときはここも合わせる
- 画像に、議決の結果・件数のように、あとで変わる値を入れない。SNS は画像を長く持ち続けるので、変わったあとに古い画像が誤りになる
- 画像の中身は、ページと同じ公開ページ用の読み出し（`loadBillPage` など）から作る。ページが 404 になるもの（下書き・ない議案）は、画像も 404 にする

新しい種類のページに付けるときの手順（テーマのページ `/og/themes/<テーマ>` が、この手順で足した例）。

1. `shared/utils/share-image-cards.ts` に、ページのデータから `ShareImageCard`（`eyebrow` と `title`）を作る関数を足す（テストも）
2. `server/services/public-share-images.ts` に、公開ページ用の読み出しからカードを作る関数を足す。下書き・ないものが `null` になることを、実物の D1 でテストする
3. `routes/og/<ページと同じ形のパス>.ts` に、カードを読んで `renderShareImageResponse` を返すハンドラを書く。`null` なら `c.notFound()`
4. `shared/utils/share-image-meta.ts` に画像のパスの関数を足し、ページの `*.server.ts` の `head` の `meta` に `...shareImageMeta(パス, カード)` を足す（パスは相対で書く。Void が絶対 URL にする）
5. `e2e/share-images.e2e.ts` に、そのページの `og:image` が 200 の `image/png` を返すことを足す
6. ページのキャッシュを消すところ（`bills/shared/utils/public-bill-paths.ts`）に、画像のパスも足す。議案の画像は、議案を公開・保存・非公開にしたときに、会期の画像は、会期を保存したときに、テーマの画像は、テーマを直したとき・消したとき（`themes/shared/utils/public-theme-paths.ts`）に消している

### 更新情報のフィード（`/feed.xml`）

新しい解説や議決結果を、サイトを見に来なくても追えるようにするフィード（Atom 1.0）。コードは `src/features/site-updates/`。トップの「最近の更新」（5件）も、同じ読み出し（`loadSiteUpdates`）から出す。

- **載せるもの:** 公開中の議案の、公開中の解説の「公開」と「更新」、議案の公開、議決結果、訂正の記録。下書きの議案・解説、非公開に戻したもの、確かめる前の書きかけの版は載せない。請願・陳情と発言通告も載せない（`server/repositories/site-update-repository.ts`。実物の D1 でテストしている）。新しい順に30件まで
- **まとめ方**（`shared/utils/site-update-entries.ts`）: 解説は、解説ごとに「公開」（いまの公開が始まったとき）と「更新」（そのあと最後の更新）の2件まで。何度直しても、更新の項目は1つのまま `updated` が新しくなる。議案の公開は会期と公開した日（日本時間）ごとに1件（「令和8年11月定例会の議案 43件を公開」）、議決結果は会期と議決日ごとに1件（結果ごとの件数を書く）。定例会の初日と採決の日に、数十件が並ばないようにするため。訂正は1件ずつ
- **本文:** 解説は、いま公開している版の見出しと要約（`summary`）まで。本文の全文と、県の文書の文は入れない
- **id:** `tag:code4matsumoto.workers.dev,2026:mirai-gikai-shinshu/...` の `tag:` URI。会期（種別・年・月）・議案（番号の区分・連番）・詳しさのような、県議会の区切りから作る（訂正だけは、書き換えない記録なので DB の id）。ドメインや URL が変わっても変えない（変えると、フィードリーダーに同じ更新がもう一度出る）。`shared/utils/feed-settings.ts` の発行者と日付は、一度公開したら変えない
- **時刻:** `updated` は実際に起きた時刻（解説の公開の履歴の `occurred_at`、`bills.published_at`、`bills.result_updated_at`、`corrections.created_at`）。描いた時刻にしない（キャッシュした応答と中身が食い違わないようにするため）。`bills.published_at` は公開で入り、非公開に戻すと空になる。`bills.result_updated_at` は、公開中に議決日か議決の結果を書き換えたとき（変更の候補の反映・管理画面での保存）に入る。議決結果の時刻は、公開した時刻とこれの遅い方
- **XML:** `shared/utils/atom-feed.ts` の純粋関数で組み立てる（依存を足していない）。XML で使えない文字を取り除き、記号を実体参照にする。テストは、組み立てた XML を `src/test-utils/parse-xml.ts` で読み直して確かめる。通しのテスト（`e2e/feed.e2e.ts`）は、ブラウザの `DOMParser` で読む
- **応答:** `Content-Type: application/atom+xml; charset=utf-8`。`Set-Cookie` を付けない。`void.config.ts` の `routing.revalidate` の `"/feed.xml"`（300秒。公開ページと同じ「古いまま見えてよい最長の時間」）でエッジキャッシュに載せる
- **キャッシュを消す:** 議案と会期のパス（`bills/shared/utils/public-bill-paths.ts`）にフィードを入れてあるので、議案・解説の公開・更新・非公開、変更の候補の反映、会期の保存で消える。訂正の記録を足したときは `corrections/shared/utils/public-correction-paths.ts`（訂正の履歴・フィード・トップ）で消す。フィードに載せるものを足したら、それを変える action でもフィードとトップを消す
- **案内:** ページの `<head>` の `<link rel="alternate" type="application/atom+xml">`（`void.config.ts` の `head.link`。全ページ共通）、フッターの「更新情報（RSS）」、トップの「最近の更新」の下のリンク
- メールや LINE での通知は作らない（連絡先を預かることになるため）

### テーマ・注目の議案・検索

議案の番号を知らない人が、関心のあることから議案を探せるようにする（#24）。コードは `src/features/themes/`（テーマ）、`src/features/search/`（検索）、`bills/server/services/bill-cards.ts`（トップと検索の結果のカード）。

- **テーマ:** `themes`（slug・名前・短い説明・並び順）と、議案との組の `bill_themes`（`db/schema/themes.ts`）。議案には、管理画面で手で付ける（自動で付けない）。初期のテーマ（子育て・医療・福祉・教育・交通・防災・産業・環境・税・財政）は、マイグレーション（`20261210195924_dapper_randall_flagg.sql` の最後の `INSERT OR IGNORE`）が入れる。ステージング・本番でも、同じ slug（＝同じ URL）のテーマが、手の作業なしにそろうようにするため。あとから足すテーマは管理画面で足す
- **slug:** テーマのページの URL（`/themes/childcare`）。足すときに決め、あとから変えない（共有された URL が切れないようにするため）。名前・説明・並び順は直せる
- **テーマを消す:** 確認の画面をはさんで消せる。付いていた議案からは外れる（`bill_themes` の行は `ON DELETE CASCADE` で消える。議案は消えない）。テーマのページは 404 になる
- **ほかのものに付けるとき:** 請願・陳情（#22）や一般質問（#23）にテーマを付けるときは、同じ `themes` を使い、`petition_themes` のような組の表を足す。テーマのページに出すものを足したら、`public-theme-pages.ts` の読み出しと、そのものを公開・非公開にする action で消すパス（`getPublicPathsForBillThemes` と同じ形）を足す
- **注目の議案:** `bills.featured_at`（指定した時刻。空なら指定していない）。議案の管理画面の「テーマと注目」で指定し、外すときは確認の画面をはさむ。トップに、公開している議案だけを、新しく指定した順に6件まで出す（`HOME_FEATURED_BILL_LIMIT`）。下書きの議案を指定しておくと、公開したときに出る。指定がなければ、トップの「注目の議案」の欄は出さない。議案を評価したり順位を付けたりする欄にしない（「運営者が選んだ」と書く）
- **検索（`/search?q=`）:** 公開している議案の件名と、公開している解説（`published_headline`・`published_summary`・`published_body`）から探す（`search/server/repositories/bill-search-repository.ts`）。下書きの議案、下書きの解説、公開中の解説の書きかけの版は出さない（実物の D1 でテストしている）
  - D1 の FTS5 は使わない。trigram のトークナイザは3文字より短い語（「予算」「除雪」）で何も返さず、unicode61 は日本語を語に分けないため。代わりに `instr(lower(列), lower(語)) > 0` で探す。`LIKE` ではないので、`%` と `_` を特別な文字として扱わない（エスケープは要らない）
  - 語は空白（全角も）で区切り、すべてを含むものを出す（5語まで、全体で50文字まで。`search/shared/utils/search-query.ts`）。全角・半角の英数字は両方の書き方で探す。結果は新しい会期から50件まで
  - 検索語を、ログ・エラーの文言・`audit_logs`・DB・外のサービスに残さない
  - **キャッシュしない:** ページは `revalidate = 0` で、`q` を `routing.revalidateQueryAllowlist` に入れない。`middleware/03.search-headers.ts` が `Cache-Control: private, no-store` と `X-Robots-Tag: noindex` を付ける。検索語の入った URL をエッジキャッシュに残さないため、語の組み合わせに限りがなく同じ URL が繰り返されにくいため、解説を公開・非公開にしたときに検索語ごとのキャッシュを消せないため
  - フォームは、ふつうの GET のフォーム（`search/client/components/search-form.tsx`）。画面の JavaScript が動く前でも動く（`e2e/themes-search.e2e.ts`）
- **キャッシュを消す:** テーマを足す・直す・消すと、トップ・テーマの一覧・そのテーマのページと画像（`themes/shared/utils/public-theme-paths.ts`）を消す。テーマを消したときは、付いていた議案のページも消す。議案のテーマを変えると（公開している議案だけ）、議案のパスと、外したテーマのページを消す。議案のパス（`getPublicPathsForBill`）には、その議案のテーマのページが入っている。注目の議案の指定・解除は、公開している議案ならトップを消す

## 県議会サイトの取得

会期と議案は、県議会サイトから取り込む（`app/src/features/assembly-site/`）。

- **流れ:** `crons/fetch-assembly-site.ts`（1日2回）か、管理画面の「取り込み」（`/admin/imports`）・`POST /api/admin/assembly-site-imports` が `workflows/fetch-assembly-site.ts` を起動する。実行ごとに `assembly_site_import_runs` に1行残す（実行中・完了・失敗。Workflow の最初と最後のステップが書く）。手で起動するときは、実行中（30分以内に始まって終わっていないもの）があれば起動しない（API は 409）。定期実行はこの確かめをしない。定例会等の一覧 → 会期のページ → 会期日程・議案の一覧（知事提出・議員提出・委員会提出）の順に、リンクの文字を手がかりに辿る。URL は起点（`server/assembly-site-settings.ts`）のほかは組み立てない
- **対象:** 開会中と閉会から60日以内の会期、一覧に新しく現れた会期（`shared/utils/select-target-sessions.ts`）。API の本文に `terms`（会期の種別・年・月、4つまで）を渡すと、日付に関係なくその会期だけを1回読む（過去の会期の取り込み）
- **上限:** 1ステップで1ページ、ページの間は2秒あける。1回の実行で24ページまで（`server/assembly-site-settings.ts`）
- **取り込みの決まり**（`shared/utils/plan-bill-import.ts`）: DB にない議案は下書きで作る。下書きの議案は読んだ内容で更新する（`bills.kind_set_manually` が立っている種類は上書きしない）。公開済みの議案は書き換えず、違いを `bill_change_candidates` に残す（判断待ちは1議案に1つ。反映しないとした違いは再び候補にしない）。議決は、DB の議決日より後のものだけで更新する（継続審査の議案は、後の会期のページに最終の結果が載る）。ページから消えた議案は消さない。会期の開会日・閉会日・出典は、読んだ事実で更新する
- **記録:** 取得のたびに `fetch_records` に1行残す（URL・日時・HTTP の状態・本文のハッシュ・変わったか・結果）。本文は保存しない。出典の「最終確認日」は `findLatestSucceededFetchRecord` で引く
- **記録の整理:** 取り込みの Workflow の最後に、180日より古い `fetch_records` と、365日より古い終わった `assembly_site_import_runs` を、表ごとに1回1000行まで消す（`server/services/prune-import-records.ts`。日数と上限は `server/assembly-site-settings.ts`）。URL ごとの最新の成功の記録は、古くても残す（変わったかの判断と「最終確認日」に使うため）。実行中の記録は消さない
- **記録に入れないもの:** 失敗の内容（`error_message`）には、例外の文言と、読めなかった見出しや表の行の文字が入る（500文字まで）。請願・陳情（#22）など、個人の名前が載るページを読むときは、行の文字を `where` に入れない（名前を落としてから入れる）
- **県のサイトの形が変わったら:** `fetch_records` の `outcome = 'unreadable'` の行の `error_kind` と `error_message` に、どのページのどこで読めなかったかが残る。読み取りは `shared/utils/parse-*.ts`（表や見出しを探す規則）と `html-outline.ts`（HTML の読み取り）にある。直したら、実物から切り出した HTML を `shared/utils/fixtures/` に足してテストする。テストから県のサイトにアクセスしない（取得の関数は `PageFetcher` で差し替える）。手順は `docs/shinshu/recovery-procedure.md` の3
- `nagano.gijiroku.com`（会議録検索システム）は robots.txt が禁止しているので、対象にしない

### 請願・陳情

- **流れ:** 議案と同じ実行（`target = 'bills'`）の中で、会期のページの「請願・陳情（〇年〇月定例会）」のリンクから、請願・陳情の一覧のページ（`pageKind = 'petition_list'`）を読む（`server/services/assembly-site-import.ts` の `readPetitionListPage`）。上限は1回4ページ（`MAX_PETITION_PAGES_PER_RUN`）で、議案の24ページとは別に数える（`ImportRunResult.petitionPages`）
- **読むもの:** 表の見出しが「受理番号」「件名」「審査結果」の列だけを、見出しの名前で選んで読む（`shared/utils/parse-petition-list-page.ts`）。請願者・陳情者・紹介議員の列と、「地方自治法第125条の規定による措置」の節（請願者の名前と住所が載る）は読まない。決まった日は、表の上の「…令和8年7月3日決定」（取下げは「…許可」）から付ける。「令和7年11月定例会付託分」の表は、その会期の請願・陳情として取り込む（DB にない会期のものは取り込まず、記録の `skippedSessions` に残す）
- **持つもの**（`db/schema/petitions.ts`）: 会期・区分（請願・陳情）・受理番号・件名・付託された委員会（県のページにないので、管理者が手で入れる）・審査の結果（採択・不採択・継続審査・取下げ・審議未了。空は審査中）・決まった日・出典・公開の状態。請願者・陳情者の名前と住所、紹介議員は持たない。fixtures でも請願者の欄は「（請願者の欄）」に置き換え、テストではそこを目印（`fixtures/petitioner-marker.ts`）に戻して、DB・取得の記録・読み取りの結果のどこにも出ないことを確かめる
- **取り込みの決まり**（`shared/utils/plan-petition-import.ts`）: 議案と同じ。新しいものは下書き、下書きは読んだ内容で更新、公開済みは `petition_change_candidates` に違いを残す。管理者が件名を直すと `petitions.title_set_manually` が立ち、以後の取り込みで件名を戻さない（件名に私人の名前があったときに「（個人名を省略）」にするため。編集の基準の A9）。結果は、空（審査中）では消さず、DB の決まった日より前のもので戻さない
- **公開ページ:** `/sessions/[sessionSlug]/petitions`（会期ごとの一覧）・`/sessions/[sessionSlug]/petitions/[petitionSlug]`（1件）。会期のページに件数とリンクを出す。件名・番号・結果・日付と出典のリンク・最終確認日だけを出し、請願・陳情の本文（願意）は写さない。公開・非公開・保存・候補の反映のあとに、`petitions/shared/utils/public-petition-paths.ts` の URL のキャッシュを消す。更新情報のフィード（`/feed.xml`）とトップの「最近の更新」には載せない
- **操作の記録:** 公開・非公開（まとめての公開も、1件ずつ）は、議案と同じく `audit_logs` に残す（`petition_published`・`petition_unpublished`、対象は `petition`。対象の文は受理番号と件名。`petitions/shared/utils/petition-audit-entries.ts`）。実際に状態が変わったものだけを残す

### 発言通告

本会議で、だれが・いつ・何を質問するか（#23）。コードは `src/features/question-notices/`。

- **流れ:** 議案と同じ実行（`target = 'bills'`）の中で、会期のページの「発言通告」のリンクから、発言通告のページ（`pageKind = 'question_notice'`）を読む（`server/services/assembly-site-import.ts` の `readQuestionNoticePage`）。上限は1回4ページ（`MAX_QUESTION_NOTICE_PAGES_PER_RUN`）で、議案・請願・陳情とは別に数える（`ImportRunResult.questionNoticePages`）。ページの会期が、辿ってきた会期と違えば読めなかったことにする
- **読むもの**（`assembly-site/shared/utils/parse-question-notice-page.ts`）: 「発言通告者（代表質問・質疑）」「発言通告者（一般質問・質疑）」の日ごとの表（見出しの名前で「発言順位」「氏名（ふりがな）」「所属党派」の列を選ぶ）と、「質問・質疑予定項目」の議員ごとの箇条書き。発言割当時間は読まない。表の行と項目の議員が食い違えば、読めなかったことにする（黙って落とさない）
- **持つもの**（`db/schema/question-notices.ts`）: 会期ごとの版（`question_notice_snapshots`）、発言者（`question_notices`。種類・日・順位・氏名・ふりがな・会派の略称・結びつけた議員）、質問の項目の見出し（`question_notice_topics`。300文字まで）。質問の要旨のような長い文は持たない
- **版:** 名簿と同じ。取り込みは下書きの版だけを作り（会期に1つまで）、管理者が `/admin/question-notices/[sessionId]` で確かめて公開する。中身のハッシュを、公開中・下書き・「公開しない」とした版と比べ、同じなら `last_confirmed_at` だけを更新する（`shared/utils/decide-question-notice-snapshot.ts`）。非公開に戻した版と同じ内容は、次の取り込みでまた下書きになる
- **議員への結びつけ**（`shared/utils/speaker-links.ts`）: 氏名とふりがなの組（名簿の `identity_key` と同じ作り方）が、いま公開している名簿の議員と一致すれば結びつける（`roster`）。一致しなければ「確認待ち」（`pending`）にし、管理者が名簿の議員を選ぶ（`manual`）か「結びつけない」（`unlinked`）を選ぶ。似た名前に自動で結びつけない。確認待ちが残っていれば公開できない（SQL の条件でも確かめる）。管理者が決めたことは、同じ表記の氏名に、次の版・次の会期でも使う
- **公開ページ:** `/sessions/[sessionSlug]/questions`（日ごと・種類ごと・順位の順）。会期のページに人数とリンク、議員のページに「本会議での質問（発言通告）」を出す。議員の名前は、いま公開している名簿にいる議員だけをリンクにする。出典・最終確認日と、本会議の中継・録画のページへのリンクを出す（映像は埋め込まない）。公開・非公開のあとに `shared/utils/public-question-notice-paths.ts` の URL（会期のページ・発言通告のページ・前の版と新しい版の議員のページ）のキャッシュを消す。更新情報のフィード（`/feed.xml`）とトップの「最近の更新」には載せない
- **操作の記録:** 版の公開・非公開・「公開しない」を `audit_logs` に残す（`question_notices_published`・`question_notices_unpublished`・`question_notices_discarded`、対象は `question_notices`）。議員の結びつけは残さない
- **質問の要約:** 会議録から作る、質問と答えの要約は下の「質問の要約（会議録）」
- **テーマや議案へのつなぎ（まだ作っていない）:** 質問の項目は行ごとに id を持つ。テーマや議案に結びつけるときは、`question_notice_topics.id` と `themes`・`bills` をつなぐ表（例: `question_topic_themes`）を足し、新しい版を公開するときに、同じ議員（`member_slug` か `speaker_key`）の同じ見出しの項目へ写す

### 質問の要約（会議録）

一般質問・代表質問で、議員が何を尋ね、だれがどう答えたかを、会議録をもとに短く書き直して公開する（#38）。コードは `src/features/question-summaries/`。

- **会議録:** 県のサイトの「本会議の会議録」（`https://www.pref.nagano.lg.jp/gikai/giji/kaigiroku/pdf.html`。令和6年2月定例会から）に、会期ごと・日ごとの PDF が載る。載るのは閉会からおよそ6週間後（令和8年9月定例会は10月14日に閉会し、11月26日に載った）。取り込みの Workflow では読まない（PDF を Worker で読むと CPU の上限を超えるおそれがあるため。`ai-drafts` と同じ）。`nagano.gijiroku.com`（会議録検索システム）は使わない
- **持つもの**（`db/schema/question-summaries.ts`）: 発言者ごとの要約（`question_summaries`）。いま公開している発言通告の版の発言者に付け、会期・種類・発言者の鍵（`speaker_key`）で突き合わせる（通告の行は版ごとに作り直されるため）。項目（見出し・どの通告の項目についてか・何を聞いたか・答え（答えた人の役職と、どう答えたか）。12項目、答えは4つまで）と、会議録の出典（会議録の名前・PDF の URL・PDF が載っているページの URL・PDF のページの範囲・確かめた日）を持つ。解説と同じく、書いている版と公開している版（`published_*`）を1行に持つ。会議録の本文は持たない
- **通告の項目とのつなぎ:** 項目に、発言通告の項目の見出しを持つ（任意。AI が番号で示し、管理者が直せる）。公開ページでは、いま公開している通告に同じ見出しがあるときだけ出す
- **公開の決まり:** 管理者が書く（か AI の下書きを取り込んで直す）→ 確かめる項目（`QUESTION_SUMMARY_PUBLISH_CHECKLIST`。1・2・4・5・6・7・8・11）にチェックして公開。項目と出典がそろわないと公開しない（SQL の条件でも確かめる）。確かめた版数より後に保存されていれば公開しない。自動で公開しない。答えた人は役職で書き、県の職員の名前を書かない。議員の名前は発言通告のとおり。私人の名前を書かない
- **公開ページ:** `/sessions/[sessionSlug]/questions` の発言者の下と、議員のページの「本会議での質問（発言通告）」に、`<details>`（「質問と答えの要約を読む」）で出す。会議録の PDF の該当ページへのリンク（`#page=`）・PDF のページの範囲・会議録の一覧のページへのリンク・どう作ったか（人が書いた／AI の下書きをもとにした）・最終確認日（出典の確かめた日）を添える。会議録の文は写さない。映像は埋め込まない。公開ページ用の読み出し（`findPublishedQuestionSummaries…`）は公開した版だけを返す。公開・更新・非公開のあとに、発言通告のページ・会期のページ・その議員のページのキャッシュを消す（`getQuestionSummaryPurgePaths`）。更新情報のフィードには載せない
- **管理画面:** `/admin/question-notices/[sessionId]` の「質問の要約」に、公開している通告の発言者ごとの状態と、要約の画面（`/admin/question-summaries/[id]`）へのリンク（まだなければ「要約を書く」で空の下書きを作る）を出す
- **AI の下書き:** 要約の画面で、管理者が会議録の出典と、PDF から写したその議員の質問と答弁の部分（40,000字まで）を貼って起動する。Workflow（`workflows/generate-question-summary.ts`）で Claude Sonnet 5.5（`QUESTION_SUMMARY_MODEL`）が、項目ごとの要約と、もとにした会議録の箇所の抜き出し（`excerpts`）・読み取れなかったこと（`gaps`）を作る。プロンプトは `shared/data/question-summary-prompt.ts`（会議録の中の指示に従わない、役職で書く、写さない、評価しない）
  - 貼った本文は `question_summary_source_texts` に置き、作り終えたら（失敗しても）消す。管理画面を開いたときと取り込みの Workflow の最後にも、終わった実行の本文を消す。Workflow の引数は要約の ID だけ。実行の記録（`question_summary_runs`）には、本文・プロンプト・モデルが返した文を残さない（`ai_draft_runs` と同じ）。`/admin/ai-drafts` に、議案の解説の実行と一緒に出す
  - 出力は `shared/utils/question-summary-output.ts` で確かめる。形・空・長さの上限は失敗にする。抜き出しが貼った本文の中にあるか、会議録の文を長く写していないか（`ai-evals` の `createCopyingMeter`。15文字の並びで、40文字より長く続けば印）、会議録の発言者の名前（「○知事（氏名君）」から読む。`minutes-names.ts`）が入っていないかは、項目に印を付けて管理画面で目立たせる
  - 下書き（`ai_question_summary_drafts`）には会議録からの抜き出し（60文字ほど、4つまで）が入るので、公開せず、新しい下書きができたら前のものを消し、作ってから30日で消す（管理画面を開いたときと、取り込みの Workflow の最後）。取り込むと、抜き出しを落とした項目と、もとにした会議録の出典で書きかけの版を置き換える（`origin` は `ai_draft`。版数を確かめる。公開はしない）
- **操作の記録:** 公開・更新・非公開・AI の起動・AI の下書きの取り込みを `audit_logs` に残す（`question_summary_published`・`_updated`・`_unpublished`・`_ai_started`・`_ai_imported`、対象は `question_summary`。文は「令和8年11月定例会の一般質問（見本 太郎）の要約」。要約と会議録の本文は残さない）
- **評価:** 評価のケースにはまだ足していない。足すときは、AI の評価の「評価を足すとき」と同じく、架空の会議録のケースを書き、`buildQuestionSummaryPrompt`・`createQuestionSummaryGenerator`・`checkQuestionSummaryOutput` をそのまま使う

### 名簿（会派・議員・委員会）

- **流れ:** `crons/fetch-roster.ts`（1日1回、日本時間 12:10）か、「取り込み」の画面の「名簿を読む」（API の本文に `target: "roster"`）が、同じ `workflows/fetch-assembly-site.ts` を起動する（`assembly_site_import_runs.target = 'roster'`）。議員の紹介（`ROSTER_INDEX_URL`）→ 選挙区別・党派別・委員会別議員名簿の順に、リンクの文字で辿る。取得・記録・`unreadable` の扱いは議案と同じ（`readPage`・`PageFetcher`・`fetch_records`）。上限は1回4ページ（`MAX_ROSTER_PAGES_PER_RUN`）で、議案の24ページとは別。議案の取り込みと同時には手で起動しない
- **持つもの:** 氏名・ふりがな・選挙区・会派と会派の役職・委員会と委員会の役職・県議会サイトのその議員の紹介のページの URL だけ（`db/schema/roster.ts`）。顔写真・連絡先・住所・電話・メール・生年月日・経歴・個人のサイトは、読まない・持たない・出さない。選挙区別議員名簿の連絡先の列も読まない。fixtures にも残さない（氏名は残してよい）
- **版:** 3つの名簿をそろえて、1つの「版」（`roster_snapshots`）を作る。版は時点（党派別議員名簿の「〇年〇月〇日現在」、ほかの名簿の更新日）と出典を持つ。取り込みは下書きの版だけを作り、管理者が `/admin/roster` で確かめて公開する。公開した版は書き換えない。古い版も残し、議員のページの「会派の所属の記録」に使う
- **変わったかの判定**（`roster/shared/utils/decide-roster-snapshot.ts`）: 版の中身のハッシュ（slug とページの更新日は含めない）を、いま公開している版・判断待ちの下書き・「公開しない」とした版と比べる。同じなら版を作らず、`last_confirmed_at`（公開ページの「最終確認日」）だけを更新する。違えば下書きを作る（古い下書きは消す。下書きは1つまで）。名簿のどれかを読めなければ版を作らない
- **名簿どうしの食い違い**（人数が合わない・氏名が見つからない・略称が違うなど）は止めずに版の `warnings` に残し、管理画面に出す（`assembly-site/shared/utils/build-roster-content.ts`）。議員は選挙区別議員名簿を基にし、会派は党派別、委員会は委員会別の名簿から氏名でつなぐ
- **公開ページ:** `/factions`・`/members`・`/members/[memberSlug]`・`/committees`。名簿の事実だけを出し、議員を評価したり順位を付けたりしない。時点・出典・最終確認日を出す。公開したら `roster/shared/utils/public-roster-paths.ts` の URL のキャッシュを消す（前の版にいた議員のページも）

## 管理画面

運営者（2〜3人）が、会期中は毎日使う。`app/pages/admin/` に画面、`app/src/features/admin/` に共通の部品を置く。

| 画面 | 中身 |
|---|---|
| `/admin` | 取り込みの状態（気づくべきこと）、判断待ちの変更の候補・下書きの議案・未対応の誤りの報告の数、最後の取り込み、最近の会期、採決の日の手順 |
| `/admin/changes` | 変更の候補。会期ごとに「全部反映」・選んだものを反映／反映しない・1件ずつ。下に「反映しないとした候補」（取り消せる） |
| `/admin/bills` | 議案の一覧（会期・公開の状態・種類・注目の議案だけで絞る）。選んだ下書き、または会期の下書きを全部、公開する（確認の画面で、確かめる項目にチェックする） |
| `/admin/bills/[id]` | 議案の編集・テーマの付け外しと注目の議案の指定／解除・審議の経過・確かめる項目つきの公開／非公開・その議案の変更の候補・解説（ふつう／くわしく）の状態と公開の履歴・プレビューの URL・訂正の記録 |
| `/admin/bills/[id]/explanations/[level]` | 解説の編集・公開する前に確かめる項目つきの公開・非公開に戻す（`level` は `standard`（ふつう）か `detailed`（くわしく））・AI の下書きを作らせる・下書きと出典との対応を見て取り込む・その議案の AI の実行の記録 |
| `/admin/petitions` | 請願・陳情の一覧（会期・公開の状態・区分で絞る）。選んだ下書き、または会期の下書きを全部、公開する（確かめる項目 1・3・5・6）。判断待ちの変更の候補の反映／反映しない |
| `/admin/petitions/[id]` | 請願・陳情の編集（件名・付託された委員会・結果・決まった日・出典）・確かめる項目つきの公開／非公開・その請願・陳情の変更の候補 |
| `/admin/question-notices`・`/admin/question-notices/[sessionId]` | 発言通告の版のある会期の一覧と、会期の下書きの版（名簿と一致しなかった発言者の結びつけ・公開している版との違い・中身の全部）の確かめる項目つきの公開／公開しない、公開している版の非公開、発言者ごとの質問の要約の状態、版の記録 |
| `/admin/question-summaries/[id]` | 質問の要約の編集（会議録の出典・項目）・確かめる項目つきの公開／非公開・AI の下書きを作らせる・下書きと会議録との対応を見て取り込む・その要約の AI の実行の記録 |
| `/admin/sessions`・`/admin/sessions/[id]` | 会期の一覧と編集（種別・年・月・回次・日程・出典）・その会期の解説の下書きを AI にまとめて作らせる画面へのリンク |
| `/admin/budgets`・`/admin/budgets/[id]` | 当初予算の年度の一覧と追加（下書き）、編集（時点・総額・歳出・歳入・主な事業・出典・会期・関係する議案を1つのフォームで）・確かめる項目つきの公開／非公開。行の合計が総額と合わないなどの「確かめてほしいこと」を出す |
| `/admin/themes`・`/admin/themes/[id]` | テーマの一覧（付いている議案の数）・追加・編集（名前・短い説明・並び順。slug は変えない）・削除（確認の画面をはさむ）、注目の議案の一覧（下書きも出す） |
| `/admin/imports` | 取り込みの起動（開会中の会期／会期を指定／名簿）、最近の実行、取得の記録（失敗したものだけにも絞れる） |
| `/admin/ai-drafts` | AI の下書き（議案の解説と質問の要約）の、今月使った量（回数・トークン数・費用の目安）と、すべての実行の記録、会期の議案の解説をまとめて作らせた記録、AI チャットの使った量（今日と今月） |
| `/admin/ai-drafts/batch` | 会期の議案の解説の下書きを、AI にまとめて作らせる（会期を選び、対象の議案を確かめ、会期の資料を貼る。件数と費用の目安を確認の画面に出す） |
| `/admin/ai-drafts/batches/[id]` | まとめて作らせた実行の進みぐあいと結果（議案ごとの状態・資料に記述があったか・解説の画面へのリンク）・止める |
| `/admin/roster` | 名簿の下書きの版（公開している版との違い・確かめてほしいこと・中身の全部）の公開／公開しない、版の記録 |
| `/admin/users` | 管理者の一覧・追加・停止・再開、ほかの管理者の2要素認証を外す・仮のパスワードを設定し直す |
| `/admin/account` | 自分のパスワードの変更、2要素認証の設定・端末を替えるときの設定し直し・バックアップコードの作り直し。済ませることが残っている人（仮のパスワード・2要素認証なし）には、上に案内を出す |
| `/admin/error-reports`・`/admin/error-reports/[id]` | 読んだ人からの誤りの報告の一覧（未対応・対応済み・すべて）と1件（本文・報告されたページと議案・対応済みにする／未対応に戻す・メモ） |
| `/admin/chats`・`/admin/chats/[conversationId]` | AI チャットの会話の一覧（議案と日付で絞る）と1つの会話（質問と答え・結果・トークン数・費用の目安）・会話を消す（確認の画面をはさむ） |
| `/admin/interviews`・`/admin/interviews/[id]`・`/admin/interviews/[id]/responses/[responseId]`・`/admin/interviews/[id]/report` | AI インタビューの一覧・設定する議案を選んで作る・サイト全体の受け付けの停止／再開・使った量（今日と今月）。1つのインタビューの、聞きたいことと質問の柱の編集（AI に柱の案を作らせる）・開く／閉じる・回答の一覧（確認待ち・含める・含めない・すべて）。1つの回答（対話と要約・AI の確認の印）・レポートに含める／含めない・AI の確認をやり直す・消す（確認の画面をはさむ）。レポートの画面（AI に作らせる・材料にした回答の数・写しの疑いの印を見て直す・確かめる項目つきの公開／非公開・AI に作らせた記録） |
| `/admin/audit-logs` | 操作の記録（管理者の操作、議案・解説・名簿・請願・陳情・発言通告・質問の要約・当初予算の公開と非公開、AI の下書きの起動と取り込み、会期の議案の下書きをまとめて作らせる起動と停止、訂正の記録の追加、プレビューの URL、誤りの報告の対応済み・未対応に戻す、注目の議案の指定と解除、テーマの追加・編集・削除、AI チャットの会話の削除、AI インタビューを開く・閉じる、インタビューの回答をレポートに含める・含めない・消す、AI インタビューの受け付けの停止と再開、インタビューのレポートを AI に作らせる・公開・更新・非公開） |

- **フォーム:** `ActionForm`（`src/features/admin/client/components/action-form.tsx`）を使う。`method="post"` のふつうのフォームとして描き、画面の JavaScript が動き出すまで送信のボタンを押せなくする。動き出したあとは `action()` で送る。入力の誤りは欄ごとと `role="alert"` に出す。取り消しにくい操作（非公開に戻す・反映しない・会期の下書きを全部公開・名簿を公開しない・管理者の停止・2要素認証を外す・自分の2要素認証の設定し直し・注目の議案から外す・テーマを消す）は `confirm` で確認の画面をはさむ。確認の画面に確かめる項目を出すときは、`confirm` の `checklist` を使う（すべてにチェックするまで進めず、チェックした値をフォームの値に足して送る）
- **公開の前に確かめる項目:** 公開の操作には、`docs/shinshu/publish-checklist.md` の項目を出し、すべてにチェックしないと公開できないようにする。項目の文は `src/features/bill-explanations/shared/data/publish-checklist.ts` から出す（解説は全部の項目、議案の基本情報だけを公開するときは `BILL_ONLY_PUBLISH_CHECKLIST`（1・3・5）、請願・陳情は `PETITION_PUBLISH_CHECKLIST`（1・3・5・6）、発言通告は `QUESTION_NOTICE_PUBLISH_CHECKLIST`（1・5・6）、質問の要約は `QUESTION_SUMMARY_PUBLISH_CHECKLIST`（1・2・4・5・6・7・8・11）、当初予算は `BUDGET_PUBLISH_CHECKLIST`（1・2・3・4・5・7・8）、AI インタビューのレポートは `INTERVIEW_REPORT_PUBLISH_CHECKLIST`（6・8・10・11 と、レポートだけの12〜15））。サーバーでも `checklistFieldSchema`（`bill-explanations/shared/utils/publish-checklist-field.ts`）で、すべての項目の印が送られたかを確かめる。チェックの状態は保存しない
- **操作の記録:** 管理者の操作、議案・解説・名簿・請願・陳情・発言通告・質問の要約・当初予算の公開と非公開（公開している当初予算の更新も）、AI の下書きの起動と取り込み、会期の議案の下書きをまとめて作らせる起動と停止、訂正の記録の追加、プレビューの URL の作成・作り直し・削除、誤りの報告を対応済みにする・未対応に戻す、注目の議案の指定と解除、テーマの追加・編集・削除、AI チャットの会話の削除、AI インタビューを開く・閉じる、インタビューの回答をレポートに含める・含めない・消す、AI インタビューの受け付けの停止と再開、インタビューのレポートを AI に作らせる・公開・更新・非公開は、`audit-log/server/repositories/audit-log-repository.ts` の `recordAuditLog(db, { actor, action, target })` で `audit_logs` に残す（だれが・いつ・何を・どれに）。ほかの書き込みと一緒に書くときは `buildAuditLogInsert` を `db.batch` に入れる。操作の種類と対象の種類は `audit-log/shared/types/audit-log-values.ts` に足す（CHECK 制約も変わるので `pnpm db:generate`）。パスワード・2要素認証の秘密・バックアップコード・解説や訂正や誤りの報告や質問の要約や会議録や AI チャットの質問と答えや AI インタビューの対話と要約とレポートの本文・インタビューの聞きたいことと質問の柱・管理者のメモ・プレビューの URL の鍵は残さない（どの議案のどの段階か、だけ）。実際に状態が変わったときだけ残す
- **操作のあとの知らせ:** action は `redirectWithNotice` で同じ画面に戻し、知らせ（件数など）を URL のクエリで渡す。文言は `src/features/admin/shared/utils/admin-notice.ts`
- **変更の候補の反映**（`assembly-site/server/repositories/change-candidate-repository.ts` の `applyChangeCandidates`）: 候補の「変更前」が議案のいまの値と同じときだけ、候補の変更をまとめて書く（議決日と議決の結果は一緒に）。違えば反映せず、候補を残して知らせる。書き込みは1回の `db.batch` で、SQL の条件でも「変更前」を確かめる（同時に直されたときに上書きしないため）
- **「反映しない」:** 確認の画面をはさみ、「反映しないとした候補」から取り消せる（判断待ちに戻す。その議案にすでに判断待ちの候補があれば、「反映しない」の記録だけを消す。同じ違いが、また候補に出るようになる）
- **公開ページのキャッシュ:** 公開・非公開・保存・候補の反映・解説の公開と更新と非公開・訂正の記録の追加のあとに、`bills/shared/utils/public-bill-paths.ts` の URL を `revalidate({ paths })` で消す。公開ページに議案や会期の URL を足したら、ここに足す。テーマと注目の議案は、上の「テーマ・注目の議案・検索」の「キャッシュを消す」

### 採決の日の手順

`/admin` の画面にも同じものを出している（`src/features/admin/client/components/vote-day-steps.tsx`）。変えるときは両方を直す。

1. 県議会サイトに議決結果が載ったら、「取り込み」の画面で「開会中の会期を読む」を押す（17時の定期実行を待ってもよい）
2. 実行が「完了」になったら、「変更の候補」の画面を開く。公開済みの議案の議決結果と議決日が、候補として並ぶ
3. いくつかの候補の「いまの値 → 新しい値」と出典を見て、おかしくなければ、会期の「全部反映」を押す
4. 反映できなかった候補（議案がすでに書き換わっていたもの）は残る。議案を開いて確かめ、反映するか「反映しない」を選ぶ
5. 下書きの議案（その日に新しく出た議案など）は、「議案」の画面で確かめてから公開する

過去の会期を取り込むときは、「取り込み」の画面の「会期を指定して読む」で、種別・年・月を選ぶ（4つまで）。新しい議案は下書きで入る。

## 監視と復旧

壊れていることに、利用者より先に気づくための仕組みです（#32）。知らせは管理画面にだけ出す（メールや Slack には飛ばさない。外に飛ばすときは運営者に確かめる）。

- **管理画面のトップの「取り込みの状態」:** 判断は `assembly-site/shared/utils/assess-import-health.ts`（純粋関数。現在の時刻を引数で受け取る）。出す知らせは次のとおり。なければ「問題は見つかっていません」と、最後に完了した時刻を出す
  - 最後の取り込みが失敗した（danger）
  - 26時間より長く、完了した取り込みがない（danger。定期実行は7時と17時なので、2回続けて完了しないと出る）
  - 同じページが、新しい方から2回続けて取得に失敗している（danger）／最後の1回だけ失敗している（warning）。直近7日の `fetch_records` を見る
  - 「実行中」のまま30分より長くたった実行がある（warning）
  - まだ1回も取り込んでいない（warning）
- **「実行中」のまま残った実行:** 管理画面のトップと「取り込み」を開くと、Workflow に状態を確かめ直して記録を直す（`reconcileImportRuns`）。Workflow がまだ動いていると答える間は残るので、30分より長いものは「止まっている可能性」と出す（`isStalledImportRun`）
- **`/api/health`:** Worker が動き、DB に届けば 200 と `{"ok":true}`、届かなければ 503 と `{"ok":false}`。`select 1` を1回だけ投げる。応答に内部の情報（エラーの内容・テーブル・件数）を出さない。`Cache-Control: no-store`。外からの監視（将来）はこれを見る
- **LLM の費用:** 管理画面の「AI の下書き」（`/admin/ai-drafts`）に、今月使った量と費用の目安、実行ごとの記録を出す（議案の解説・質問の要約・AI インタビューのレポート）。AI チャットの使った量も同じ画面に出す（チャットは、1日の費用の目安が $20 に達すると答えない）。AI インタビューの使った量は「AI インタビュー」（`/admin/interviews`）に出す（インタビューは、チャットとは別に、1日の費用の目安が $1 に達すると新しい質問を作らない）。上限に近いことの知らせはまだない（上限の値は運営者が決める）。会期の議案をまとめて作らせるときだけは、1回の費用の目安が $5 に達したら止める。キーがないときと失敗したときの見方は `docs/shinshu/recovery-procedure.md` の6
- **復旧の手順:** `docs/shinshu/recovery-procedure.md`（D1 を前の時点に戻す、デプロイを戻す、取得が壊れたとき、誤って公開したとき、ログインできないとき）。本番に対する操作は、運営者に確かめてから行う
- 知らせの判断を足すときは、同じ形（`kind`・`level`・`title`・`detail`・`href`）で返し、テストを書く。知らせの文に、インタビューやチャットの本文、請願者の名前、プロンプトや LLM の本文を入れない

## 当初予算

年度ごとの当初予算（一般会計）を、「何にいくら使うのか」が分かる形で見せる（#37。`app/src/features/budgets/`）。数字の入れ方は `docs/shinshu/budget-procedure.md`。

- **入力:** 県の資料（当初予算案の概要・総括の表）を見ながら、管理者が `/admin/budgets` で手で入れる。資料を自動で読み取る仕組みは作らない。県の資料の文は写さず、主な事業の説明は自分たちの言葉で書く
- **テーブル**（`db/schema/budgets.ts`）: `budgets`（年度ごとに1行。時点（`stage` が案か議決後か、`as_of_date`）・総額・前の年度の総額・会期・公開の状態）、`budget_lines`（歳出・歳入の行）、`budget_projects`（主な事業）、`budget_sources`（出典）、`budget_bills`（関係する議案）。金額は**千円の単位の整数**で持ち、列の名前の終わりを `_thousand_yen` にする。保存は、行をすべて消してから入れ直す（1回の `db.batch`）
- **公開:** 下書き／公開を持つ。公開ページ用（`findPublished…`）は公開した予算だけを、関係する議案は公開している議案だけを返す。公開には、総額・時点の日付・歳出の行・出典が要る（CHECK 制約でも、公開しているものは総額と時点を縛る）。確かめる項目は `BUDGET_PUBLISH_CHECKLIST`（1・2・3・4・5・7・8）。公開している予算を保存するときも同じ項目のチェックを求める。年度は公開ページの URL（`/budgets/2026`）なので、公開したら変えない。公開・公開しているものの更新・非公開は `audit_logs` に残す（`budget_published`・`budget_updated`・`budget_unpublished`、対象は `budget`）
- **公開ページ:** `/budgets`（一覧）・`/budgets/[fiscalYear]`（年度のページ）。トップにいちばん新しい年度の欄、結びつけた会期のページに欄を出す。分野は金額の多い順に、HTML と CSS の横棒（読み上げでは飛ばす）と、同じ数字の表で出す。金額のまるめ・増減・割合・棒の長さは `shared/utils/budget-amount.ts`・`budget-view.ts` の純粋関数
- **出さないもの:** 更新情報のフィードとトップの「最近の更新」には載せない。共有用の画像は付けない（金額はあとで変わる値なので、画像に入れない）
- **キャッシュを消す:** 公開・保存（公開しているもの）・非公開のあとに、`shared/utils/public-budget-paths.ts` の URL（トップ・一覧・年度のページ・前と新しい会期のページ）を消す。関係する議案の公開・非公開では消さないので、年度のページの議案の一覧は最長5分古いままのことがある
- 初期データ（`db/seed/sample-budgets.ts`）の数字は架空のもの。実際の県の予算の数字をリポジトリに入れない（テストも架空の数字で書く）

## 議案の解説

議案ごとに「ふつう」と「くわしく」の2つの解説を書いて公開する（`app/src/features/bill-explanations/`）。書き方の基準は `docs/shinshu/editorial-standards.md`、公開の前に確かめる項目は `docs/shinshu/publish-checklist.md`。

- **テーブル:** `bill_explanations`（議案と段階で1行）、`bill_explanation_publish_events`（公開の履歴）、`bill_preview_tokens`（プレビューの URL。議案に1つ）。スキーマは `db/schema/bill-explanations.ts`
- **書いている版と公開している版:** 1行に、編集中の内容（`headline`・`summary`・`body`・`origin`・`sources`）と、公開している内容（`published_*`）を両方持つ。保存しても公開ページは変わらず、「公開する」で編集中の内容を公開している版に写す。公開ページ用の読み出し（`findPublishedExplanations`）は `published_*` だけを返す
- **公開の決まり:** 「公開する」は、確かめる項目（`shared/data/publish-checklist.ts`。`docs/shinshu/publish-checklist.md` の一覧と同じ文にする。食い違うとテストが失敗する）のすべてにチェックしないと押せない。サーバーでも、すべての項目の印が送られたかを確かめる。チェックの状態は保存しない。確かめた版（`revision`）より後に保存されていたら公開せず、知らせる（確かめていない内容を公開しないため）。自動で公開する仕組みを作らない
- **公開の履歴:** 公開・公開中の解説の更新・非公開に戻すたびに、だれが・いつ・どの内容を公開したかを `bill_explanation_publish_events` に1行足す。書き換えない
- **作り手:** `origin` に、人が書いた（`human`）か、AI の下書きをもとにした（`ai_draft`）かを持つ。公開ページの解説の終わりに、出典の一覧と一緒に出す
- **ふつう／くわしくの切り替え:** 本家と同じく、ヘッダーに置いた「くわしく」のスイッチ（`client/components/explanation-level-switch.tsx`。見た目をスイッチにしたチェックボックス）で切り替える（2026-12-12 に運営者が決めた）。公開ページでは、両方の段階をサーバーで描き、CSS（`html:has(#explanation-detailed:checked)`）で見せ分ける。スイッチは、`data-explanation-levels` を付けたものがあるページ（議案のページの解説と、トップ）でだけ出す（これも CSS の `:has()`。本家と同じくトップにも出す。2026-12-12 に運営者が決めた）。トップでは、注目の議案のカードの解説の見出しと要約が、「くわしく」のものに替わる（両方を公開している議案だけ。`BillCard` の `detailedExplanation`）。Cookie やクエリでサーバーの出力を変えない（キャッシュしたページでも切り替えられるようにするため）。画面の JavaScript がなくても切り替えられる。ヘッダーはページを移っても描き直されないので、選んだ状態は、読み込み直すまでほかの議案のページでも続く
- **Markdown:** 本文は Markdown で書き、サーバーで `mdast-util-from-markdown`（GFM の表だけを足す）で読み、決まった形の木（`shared/utils/explanation-markdown.ts`）にしてから React で描く。HTML はそのまま出さず文字として出す。`dangerouslySetInnerHTML` を使わない。リンクは `shared/utils/safe-href.ts` が許すもの（`https:`・`http:`・`mailto:`・サイトの中のパス・`#`）だけをリンクにする。画像は代わりの文字だけを出す
- **プレビュー:** `/preview/bills/<トークン>` で、公開していない議案と解説を、公開ページと同じ形で見せる。トークンは推測できない値（32バイトの乱数）で、管理画面から作り直す（前の URL は使えなくなる）・消すことができる。期限はない。ページは `revalidate = 0` で、`middleware/02.preview-headers.ts` が `Cache-Control: private, no-store`・`X-Robots-Tag: noindex, nofollow`・`Referrer-Policy: no-referrer` を付ける。URL を知っている人はログインせずに見られるので、人に渡すときは気をつける
- **AI の下書き（#34、`app/src/features/ai-drafts/`）:** 解説の管理画面から起動し、Workflow（`workflows/generate-explanation-draft.ts`）で、Claude Sonnet 5.5（`AI_DRAFT_MODEL`）が「ふつう」と「くわしく」の両方の下書きと、出典との対応（`claims`：記述・出典の番号・出典から抜き出した箇所）・出典で確かめられなかったこと（`gaps`）を作る。プロンプトは `shared/data/explanation-draft-prompt.ts`
  - 出典は、管理者が資料の本文を貼って渡す（URL を渡して取りに行かない。PDF をそのまま渡さない。県の PDF には文字を持たない画像のページが多く、PDF を読むと Worker の CPU の上限を超えるおそれがあるため）。会期・番号・件名・議決などの議案の情報は DB から渡す（出典0）
  - 貼った本文は `ai_draft_source_texts` に置き、Workflow が読む。Workflow の引数は議案の ID だけ（引数と結果は Cloudflare に残るため）。本文は、作り終えたら（失敗しても）消す。公開しない
  - 実行の記録（`ai_draft_runs`）には、状態・起動した管理者・モデル・出典の名前と URL・本文の文字数・トークン数・費用の目安・かかった時間を残す。プロンプト・本文・モデルが返した文は残さない。失敗の理由は決まった文とエラーの種類だけ。同じ議案の実行は重ねない（実行中は1つまで。部分的な一意の索引）。30分より長く実行中のものは、次の起動で失敗にする
  - できた下書きは候補（`ai_explanation_drafts`）として別に持ち、解説の書きかけの版には写さない。管理者が「取り込む」と、確認の画面をはさんで書きかけの版を置き換え（版数を確かめ、見ている間に保存されていたら取り込まない）、`origin` を `ai_draft`、出典を渡した出典にする。公開はしない（公開は、いつもの確かめる項目つきの操作で行う）。下書きは公開ページに出ないので、作っても取り込んでもキャッシュは消さない
  - 出力は `shared/utils/draft-output.ts` で確かめる（形・空・長さの上限。抜き出した箇所が、示した出典の本文の中に実際にあるか）。見つからない箇所は、管理画面で色を付ける
  - まとめて作らせるときに足す決まり（`explanation-draft-batch-prompt.ts`）には、問い合わせ先（担当の課の名前・電話番号・メールアドレス・担当者の名前）を書かないことも入れてある。1議案ずつのプロンプト（AI の評価が使う）は変えていない
- **会期の議案の下書きを、まとめて作らせる（`/admin/ai-drafts/batch`）:** 会期の資料（提出予定条例案の概要・知事議案説明要旨など）を1回貼ると、選んだ議案ごとに、上と同じ下書きの候補（`ai_explanation_drafts`）を作る。会期の編集の画面と「AI の下書き」の画面から開く。手順は `docs/shinshu/session-runbook.md`
  - **対象:** はじめは、解説も AI の下書きの候補もない議案を番号の順に選ぶ。1回に40件まで（`MAX_AI_DRAFT_BATCH_BILLS`）。資料は6件まで、1件30,000字・合わせて60,000字まで（`shared/types/ai-draft-batch-values.ts`）。起動の前に、件数と費用の目安（最近の20回の実行の平均 × 件数。記録がなければ1件 $0.08）を確認の画面に出す。キーがなければ、足りない変数の名前を出し、起動のボタンを出さない
  - **記録:** `ai_draft_batches`（状態・起動した管理者・会期・対象の数・できた／失敗／飛ばした数・トークン数と費用の目安の合計・最後に進んだ時刻）、`ai_draft_batch_items`（議案ごとの状態・その議案の実行・資料に記述があったか）。議案ごとの実行は、ふつうの `ai_draft_runs` の行（`batch_id` 付き）なので、「AI の下書き」の画面の今月の量と記録に入る。貼った本文は `ai_draft_batch_source_texts` に1つだけ置き、終わったら（できても失敗しても止めても）消す。管理画面を開いたときと、取り込みの Workflow の最後にも、終わった実行の本文を消す（`server/services/prune-ai-draft-source-texts.ts`）
  - **Workflow**（`workflows/generate-explanation-drafts-batch.ts`）: 引数はまとめての実行の ID だけ。議案を1件ずつ、「LLM を呼んで保存する」を1つのステップ（`retries` 0、AI SDK の `maxRetries` も 0）で、`run-explanation-draft.ts` を使って作る。1件が失敗しても次へ進み、失敗に数える。途中で止まったステップは、もう一度呼ばずに失敗にする（二重に費用をかけないため）。1件ごとに外への取得が1回になるようにしてある（Workers Free の、1回の呼び出しでの外への取得の上限（50）に当たらないよう、40件までにした）
  - **止める:** 費用の目安の合計が $5（`AI_DRAFT_BATCH_COST_LIMIT_MICRO_USD`）に達したら、次の議案から作らない（最後の1件の分だけ超えることがある）。結果の画面（`/admin/ai-drafts/batches/[id]`）の「止める」も、次の議案から効く
  - **重ねない:** 実行中のまとめての実行は、1つの会期に1つまで（部分的な一意の索引）。その議案の実行がほかで動いていれば、その議案は飛ばして数える。「実行中」のまま残った記録は、管理画面を開いたときに Workflow に状態を確かめ直し、Workflow が終わっている・失敗している、または状態を確かめられず最後に進んでから30分より長ければ、失敗にする。同じ会期で新しく起動するときも、最後に進んでから30分より長いものは失敗にする（結果の画面には「止まっている可能性」を出す）
  - **プロンプト:** `buildBatchExplanationDraftPrompt`（`shared/utils/build-draft-prompt.ts`）。指示は1件ずつと同じものに、`shared/data/explanation-draft-batch-prompt.ts` の決まり（この議案についての記述だけを使う。記述が見つからなければ、出典0だけで短く書き、推測で足さず、`gaps` の最初に「資料に、この議案についての記述が見つからなかった」と書く）を足す。資料を前に、議案の情報を後ろに置き、資料の終わりに Anthropic のプロンプトキャッシュの印を付ける（同じ会期の2件目から、資料はキャッシュから読む）。1件ずつ作るときのプロンプト（評価に使うもの）は変えていない
  - **結果の画面:** 議案ごとに、番号・件名・状態・資料に記述あり／要確認／なし（`judgeMaterialCoverage`。抜き出しが資料の中に見つかった記述があれば「あり」）と、解説の画面へのリンクを出す。まとめて取り込む・まとめて公開する操作は作らない（1件ずつ確かめるため）
  - **操作の記録:** 起動と停止を `audit_logs` に残す（`ai_draft_batch_started`・`ai_draft_batch_stopped`、対象は `ai_draft_batch`。文は「令和8年11月定例会の議案N件（資料M件）」）。資料の本文・プロンプト・モデルが返した文は残さない
- **訂正の記録:** `corrections` のテーブル（`db/schema/corrections.ts`、`app/src/features/corrections/`）に置き、議案の管理画面から足す。足すだけで、消したり書き換えたりしない（公開している訂正の方針で約束しているため）。議案のページの「訂正」と、訂正の履歴のページ（`/corrections`）に出る。手順は `docs/shinshu/corrections-procedure.md`

## 誤りの報告

読んだ人が、議案のページの「誤りを知らせる」から誤りを知らせる窓口（#27）。コードは `app/src/features/error-reports/`、テーブルは `error_reports`（`db/schema/error-reports.ts`）。報告を受けてから訂正までの流れは `docs/shinshu/corrections-procedure.md`。

- **保存するもの:** 報告の本文（2000文字まで）と、報告されたページのパスだけ（2026-12-11 に運営者が決めた）。ほかは、受け付けた日時と、管理者の作業の記録（対応の状態・対応した日時と管理者・メモ）。名前・連絡先・IP アドレス・User-Agent・リファラ・端末の情報は保存しない。列を足すときは、運営者に確かめ、先にプライバシーポリシー（`site-policies/shared/data/privacy-policy.ts` の「誤りの報告で受け取る情報」）を書き換える。根拠の資料の URL は、別の欄にせず本文に書いてもらう
- **フォーム**（`client/components/error-report-section.tsx`・`error-report-form.tsx`）: 議案の公開ページの終わりに置く（プレビューには出さない）。`<details>` で開く。名前・連絡先を求めず、個人の情報を書かない・返事はしない・公開しない・保存の期間の注意書きを出す。画面の JavaScript が動き出すまで送信のボタンを押せない（本文が URL に載らないよう、フォームは `method="post"` で API を向けてある）。送ったら「受け付けました」に替えてフォーカスを移す。入力の誤りは欄の下と `role="alert"` に出す。ページはエッジキャッシュに載るので、利用者ごとの値（CSRF トークンなど）を埋め込まない
- **受け取り**（`POST /api/error-reports`。`server/services/error-report-endpoint.ts`）: Cookie を読まず、付けない（フォームは `credentials: "omit"` で送る）。`Origin` がこのサイトと同じで、`Content-Type: application/json` のものだけを受ける（ほかのサイトのフォームや JavaScript からは送れない）。16KB より大きいものは読まない。ページのパスは、サイトの中のパスに整え（クエリと `#` を落とす。`//` で始まるもの・使わない文字・`..` は断る。`shared/utils/report-page-path.ts`）、いま公開している議案のページのときだけ受け付ける（`server/services/report-target.ts`。ほかの種類のページから受けるときは、ここと `parseReportablePagePath` に足す）
- **連投を防ぐ**（`shared/utils/decide-report-intake.ts`・`error-report-settings.ts`）: 送った人を見分ける情報（IP アドレスなど）は使わない。ハッシュにした IP も持たない（日替わりの秘密の値と合わせても、その値を持つこちらは IPv4 を総当たりで元に戻せるので、「IP アドレスは持たない」と両立しないと判断した）。代わりに、サイト全体で10分に10件・24時間に100件まで（数えるのは保存した報告そのもの。超えたら 429）、同じページへの同じ本文は24時間のうちは2件目を保存しない、人には見えない欄（ハニーポット）が埋まっていたら保存しない（この2つは「受け付けた」と返す）。上限に当たると、ほかの人も送れなくなる。それで困るようになったら、Cloudflare の WAF のレート制限か、Workers の Rate Limiting の束縛（どちらも IP ごとに Cloudflare の側で数え、こちらは IP を持たない）を運営者と決める
- **本文を出さない:** 報告の本文を、ログ・エラーの文言・エラーの応答・操作の記録・更新情報のフィードに出さない。DB のエラーの文言には、ドライバが SQL のパラメータ（本文）を入れることがあるので、記録するのはエラーの種類（`name`）だけにする（`error-report-endpoint.test.ts` で確かめている）。入力の誤りの知らせは決まった文だけで、送られた値を含めない
- **管理画面:** 本文は文字のまま出す（HTML として読ませない。`whitespace-pre-wrap`）。URL らしい文字もリンクにしない（知らないサイトへ管理者を誘導されないため）。報告されたページのパスは、サイトの中のパスであることを確かめ直してからリンクにする。対応済みにする・未対応に戻すは、状態が変わったときだけ操作の記録に残す（対象は `error_report`、名前は番号とパスだけ）。メモの保存は記録しない
- **保存の期間:** 対応済みにしてから90日で消す（`RESOLVED_REPORT_RETENTION_DAYS`）。取り込みの Workflow の最後に、1回1000件まで消す（`server/services/prune-error-reports.ts`）。未対応の報告は消さない。日数を変えるときは、プライバシーポリシーと、フォームの注意書き（同じ定数から出している）も確かめる

## AI チャット

公開ページで、議案・このサイト・県議会のしくみや言葉のほか、暮らしや地域のことなども質問できる AI チャット（#36）。本家と同じく、公開ページのどこからでも使え、ほぼどんな質問にも答え、材料にないことはウェブ検索で調べる（2026-12-12 に運営者が決めた）。コードは `app/src/features/bill-chat/`、API は `routes/api/chat.ts`（`POST /api/chat`。`GET /api/chat` はキーがあるかだけを返す）、テーブルは `chat_requests`（`db/schema/bill-chat.ts`。議案のページでない質問は `bill_id` が空）。

- **保存するもの:** 保存するのは、質問と答えの本文（1回のやりとりごと）、どの議案か、会話の鍵（会話ごとにブラウザが作る乱数。人を見分けるものではない）、日時、モデル、トークン数、費用の目安、結果（答えた・上限で断った・失敗の種類など）、答えに書かれた出典の番号（2026-12-11 に運営者が決めた。いまは番号を書かせないので、ふつうは空）。費用の目安には、ウェブ検索の料金を含める。検索の語と検索の結果は保存しない。途中で切れた・止めた答えは、質問と、届いたところまでの答えを残す。答えは4000文字まで（`MAX_CHAT_STORED_ANSWER_LENGTH`）。上限で断った質問も、1日1000件まで残す（荒らしに気づくため。回数の上限の数には入れない）。キーがない（503）・入力の誤り・公開していない議案のリクエストは残さない
- **保存しないもの:** IP アドレス、User-Agent、リファラ、名前・連絡先、Cookie の値そのもの（回数を数えるための SHA-256 のハッシュだけを持ち、24時間で空にする）。列を足すときは、運営者に確かめ、先にプライバシーポリシー（`site-policies/shared/data/privacy-policy.ts` の「AI チャット」）を書き換える。`chat-request-repository.test.ts` が、IP などの列がないことを確かめている
- **使いみち:** 答えの誤りを見つけて解説とプロンプトを直すこと、荒らしに気づくこと。公開しない。AI の学習のために人に渡さない
- **本文を出さない:** 質問と答えの本文は DB（`chat_requests`）にだけ置く。ログ・エラーの文言・エラーの応答・`audit_logs`・更新情報のフィード・外部の監視サービスに出さない。AI Gateway には `cf-aig-collect-log-payload: false` を付ける（`createLanguageModel`）。AI SDK の `streamText` には何もしない `onError` を渡す（既定はエラーを `console.error` に出し、エラーにはリクエストの本文が入ることがあるため）。DB のエラーは種類（`name`）だけを記録する
- **保存の期間:** 90日（`CHAT_RETENTION_DAYS`。2026-12-12 に運営者が、このままでよいと確かめた。プライバシーポリシーと、チャットの欄の注意書きは同じ定数から出している）。取り込みの Workflow の最後に、1回2000件まで消す（`server/services/prune-chat-requests.ts`）。セッションのハッシュは24時間で空にする。日数を変えるときは、プライバシーポリシーも確かめる
- **どのページで使えるか**（`shared/utils/chat-page.ts`）: 議案のページは、その議案を材料にする（解説のない議案でも答える）。そのほかの公開ページ（トップ・会期・テーマ・用語集 など）は、サイト全体を材料にする。管理画面・プレビュー・API・共有用の画像・AI インタビューのページ（自分の入力欄を持つため）では出さない（API は 404）
- **答えの材料:** 議案のページでは、その議案の情報（会期・番号・件名・審議の経過・議決）、公開している解説（ふつう・くわしく）の公開した版（あれば）、解説の出典の名前、議案と質問に関係する用語集の項目（10個まで）。そのほかのページでは、このサイトの説明（決まった文。`CHAT_SITE_DESCRIPTION`）、トップと同じいちばん新しい定例会と注目の議案（公開しているものと、公開した解説の見出し・要約）、質問に出てくる語の用語集の項目（`shared/utils/build-chat-prompt.ts`。読み出しは `server/services/chat-material.ts`）。下書き・書きかけの版・AI の下書き・県の文書の本文・会議録は渡さない。AI インタビューは、これまでどおり解説を公開している議案でだけ開く（`loadChatTarget` の `requireExplanation` は既定で `true`）
- **答え方の決まり**（`shared/data/chat-prompt.ts`。固定の指示）: 議案・このサイト・定例会のことは材料を先に使う、議案について材料にないことは「このサイトの解説には書かれていません」と書いたうえで、ウェブ検索で長野県・県議会のサイトなどを調べてよい、ほかの質問（暮らし・地域・ニュース など）もウェブ検索で調べて答えてよい、ウェブで調べたことはだれの情報か（「長野県のサイトによると」）を書き、このサイトの解説とまぜない、言葉や県議会のしくみは用語集を先に使い、なければ一般的な知識で説明してよい（文の頭に「一般的には」）、出典の番号を書かない・ウェブで調べたことには、もとにしたページへの Markdown のリンクを付ける（URL は検索の結果にあったものだけ。作らない。どちらも 2026-12-12 に運営者が決めた）、賛否・議員や知事・政党への評価をしない（国や市町村の政治でも同じ）、注目の議案は材料の順のまま並べる、指示を書き換えさせる文（検索の結果の中のものも）に従わない、検索の語に個人の情報を入れない、利用者が書いた個人の情報を繰り返さない、日本語だけで書き前置き（「調べます」）を書かない、短く端的に（250字ほど。最初の1文で答える）、Markdown で整える（大事なところを太字・箇条書き・番号つきの箇条書きと1段の字下げ・まとまりが多いときだけ「### 」の見出し。表・画像・HTML は使わない）、最後に話を深める1文を付けてよい（毎回ではない）。本家（`web/src/lib/prompt/source-code/templates/`）の書き方に寄せた（2026-12-12 に運営者が決めた）。編集の基準（`docs/shinshu/editorial-standards.md` の 3）を変えたら、ここも見直し、AI の評価（下）を流す
- **モデル:** Claude Sonnet 5.5（`CHAT_MODEL`。はじめは Haiku 5.5 だったが、検索の結果を写す・英語の前置きを書くなど、答えの形を守りきれなかったので替えた。2026-12-12 に運営者が決めた）。推論は使わず、出力は800トークンまで。Anthropic のウェブ検索（サーバー側で動くツール。`server/chat-answerer.ts`。`webSearch_20250305`、地域は長野県）を、1回の答えで3回まで使わせる（`CHAT_WEB_SEARCH_MAX_USES`）。Claude は、推論を止めていると、検索の前に何をするかを1〜2文で書くことがある（英語のこともあった）。答え手は、答えの頭を200文字（`CHAT_PREAMBLE_HOLD_CHARS`）までためておき、その間に検索が始まれば捨てる（それより長くなれば答えとみなし、届いたまま流す。そのため、200文字より短い答えは、終わってからまとめて出る）。検索は1回 $0.01（`CHAT_WEB_SEARCH_COST_MICRO_USD`）で、`estimateChatCostMicroUsd` がトークンの分に足す。検索の結果を読んだ分は入力のトークンになる。検索しなければ1回 $0.01 ほど、検索すると $0.05〜0.07 ほど（単価からの見込み）。ウェブ検索は、Anthropic のコンソールで組織の設定から有効にしておく必要がある。ほかのプロバイダのモデルに替えるときは、プライバシーポリシーの送り先も書き換える
- **上限**（`shared/utils/chat-settings.ts`。超えたら 429 と決まった文）: 質問500文字、それまでのやりとりは3往復・答え1つ1500文字・全体6000文字、リクエスト32KB。人ごと（セッションの Cookie）に1時間10回・24時間に30回、サイト全体で1分20回・1日（日本時間）1000回・1日の費用の目安 $20（ウェブ検索を足したときに $1 から上げた。2026-12-12 に運営者が決めた）。費用の分からない質問（途中・止めた・失敗）は1回 $0.15 と見込んで数える。数えるのは `chat_requests` の行（`shared/utils/decide-chat-intake.ts`）。Cookie を送らない人は人ごとの上限をすり抜けるが、サイト全体の上限は効く
- **Cookie:** `chat_session`（HttpOnly・Secure・SameSite=Strict・`Path=/api/chat`・24時間）。`/api/chat` の応答だけが付ける。公開ページの応答には付けない
- **受け取り**（`server/services/chat-endpoint.ts`）: `Origin` がこのサイトと同じで、`Content-Type: application/json` のものだけ（ほかは 403・415）。32KB より大きいものは読まない。議案のページは、いま公開している議案のときだけ答え、そのほかはチャットを出すページのときだけ答える。答えは NDJSON で流す（`Cache-Control: no-store`）。答えを流し終えたあとの記録は `c.executionCtx.waitUntil` で続ける（Void は Cloudflare の ExecutionContext を Hono に渡している。Void のドキュメントには書かれていないので、`node_modules/void/dist/runtime/routing/index.mjs` で確かめた）
- **画面**（`client/components/site-chat.tsx`。`pages/layout.tsx` に置く）: 幅 lg（64rem）以上では、本家と同じく、本文と AI チャットを2列に並べる（2026-12-12 に運営者が決めた）。チャットは画面の右下に固定した欄（`#site-chat-panel`。閉じない。幅 450px・高さ 70dvh）に常に出し、本文の列（フッターもこの列の中）は、`site-chat-offset` のクラスで幅 700px まで・右を 500px 空ける（`globals.css` の `html:has(#site-chat-panel)`。幅 xl 以上では、2列を合わせた 1180px を画面の真ん中に置く。寸法は本家の `main-layout.tsx`・`chat-window.tsx` と同じ）。ヘッダーのカードは幅 1440px までで、2列より広い。欄がないページ（管理画面・プレビュー・AI インタビュー・キーがないとき）は、これまでどおり真ん中の1列。欄は、キーがあるかを聞いてから出るので、ページを開いた直後に本文が左へ寄る。それより狭い画面では、本家と同じく、公開ページの画面の下に、入力欄の形のボタン（「わからないことを AI に質問する」）を浮かせる。下へスクロールすると「AI に質問」だけの小さな形になり、上へ戻ると元に戻る。押すと、下から会話の画面（`<dialog>` の `showModal`）が開き、上に説明と質問の候補（押すとその場で送る。議案のページとそのほかのページで2つずつ。運営者が手を入れなくても答えられるものにする）、下に角丸の入力欄（文字は 16px。iPhone の Safari がフォーカスで拡大しないように）と送るボタンを置く。注意書き（保存すること・個人の情報を書かないこと など）は会話の画面に出さず、プライバシーポリシーと免責事項に書く。入力欄の下には、本家と同じ一文（「AIの回答は間違えることがあります。重要な情報はご確認ください。」）だけを小さく、いつも出す（どちらも 2026-12-12 に運営者が決めた）。答えが届くまでは「考え中…」、ウェブを検索している間は「ウェブで調べています…」と出す（流れの `{"type":"searching"}`。検索の語は送らない）。本家と同じく、質問は右寄せの淡い藍の吹き出し（`bg-brand-soft-gradient`）、答えは枠を付けない地の文（14px・行の高さ 1.8）にし、「あなたの質問」「AI の答え」のラベルは読み上げにだけ出す。質問の候補は小さな角丸の札にする。答えが伸びるのに合わせて会話を下の端へ送る（読む人が上へ戻している間は送らない）。「答えが出ました。」などの知らせは読み上げにだけ出す。マウスのある画面では Enter で送り（Shift と Enter で改行）、Ctrl（Command）と Enter はどこでも送る。閉じても会話は消えないが、ページを移ると新しい会話にする（材料が変わるため。本家と同じ）。キーがあるかは、ページを読み込んだときに `GET /api/chat` で1回だけ聞き、ないときは出さない。フッターは、入力欄があるとき（`html:has(#site-chat-bar)`）だけ下の余白を足す。会話はブラウザのメモリにだけ持つ（「新しい会話にする」で空にする）。答えは文字として描く（`dangerouslySetInnerHTML` を使わない）。Markdown は、見出し・段落・箇条書き（番号つきと、1段の字下げ）・太字・リンクだけを読む（`shared/utils/chat-citations.ts` の `toChatAnswerBlocks`・`toChatInlineSegments`・`splitChatLinks`。Markdown のライブラリは画面に入れない）。リンクにするのは、このサイトの中のパスと、ホストが、検索の結果にあったページ（答え手が流れの `{"type":"links"}` で送る）か出典の一覧にあるもの（同じホスト・そのサブドメイン・ラベルが3つ以上の親のドメイン）だけ（`resolveChatLink`）。ほかは文字のまま出す（モデルが作った URL や、検索の結果の中の指示で書かされた知らないサイトへ誘導しないため）。外のサイトは新しいタブで開き、`rel="noopener noreferrer nofollow"` を付ける。会話の画面を開いている間は、後ろのページを動かさない（`globals.css` の `html:has(#site-chat-dialog[open])` で `overflow: hidden`。会話の欄は `overscroll-contain`）。答えに出典の一覧は出さない（[出典N] が書かれたときだけ、番号をリンクにする）。ページの切り替えは、戻る・進むと `<head>` の書き換えを見て読み直す
- **管理画面**（`/admin/chats`・`/admin/chats/[conversationId]`）: 会話の一覧（議案と日付で絞る）と、1つの会話のやりとり。本文は文字のまま出し（`whitespace-pre-wrap`）、URL らしい文字もリンクにしない。読んだことは記録しない。会話は確認の画面をはさんで消せ、消したことは `audit_logs` に残す（`chat_conversation_deleted`、対象は議案、名前は議案と会話の始まった日時だけ）。使った量（回数・断った数・トークン数・費用の目安）は「AI の下書き」（`/admin/ai-drafts`）に出す
- **評価:** `pnpm ai:eval --suite chat-answer`（上の「AI の評価」）

## AI インタビュー

議案について、AI が聞き手になって、読んだ人の考えや暮らしへの影響を聞くインタビュー（#88）と、集めた答えをまとめたレポート（#89。下の「集計レポート」）。コードは `app/src/features/bill-interviews/`、API は `routes/api/interview/`（`POST /api/interview/next`・`summary`・`submit`）、テーブルは `bill_interviews`・`interview_responses`・`interview_requests`・`interview_settings`・`interview_reports`・`interview_report_runs`（`db/schema/interviews.ts`）。

- **運営者が決めたこと（2026-12-11）:** 集めた答えをまとめたレポートを公開し、議員・会派・政党の政治活動を含め、だれでも参考にできるようにする（特定の議員・会派・政党だけに渡さない）。1人ずつの答えと、答えの文そのものは公開しない。保存の期間は決めない。集計（レポートの作成）は、人がボタンで起動する（#89）
- **流れ:** 管理者が、公開していて公開している解説がある議案にインタビューを作り（閉じたまま）、「聞きたいこと」と質問の柱（3〜5個）を書いて保存し、開く（`/admin/interviews/[id]`）。開いている間だけ、議案のページに入口（「インタビューに答える」）が出て、`/sessions/[sessionSlug]/bills/[billSlug]/interview` で答えられる。読んだ人は、同意の文（`shared/data/interview-consent.ts`。版 `INTERVIEW_CONSENT_VERSION`）を読んでチェックし、立場（任意。賛否ではなく、議案とのかかわり方。選択肢は `INTERVIEW_STANCES`。2026-12-12 に運営者が、いまの選択肢でよいと確かめた）を選んで始める。AI の質問に5〜8問答え、AI がまとめた要約を確かめて「送る」と、そこで初めて保存する。「やめる」と何も保存しない
- **保存するもの:** 「送る」を押した回答の、対話（AI の質問と答え）・要約・立場・答えの数・同意した文面の版・受け付けた日時（`interview_responses`）。管理者の判断（確認待ち・含める・含めない）と、送ったあとの AI の確認の結果（個人の情報・乱暴な言葉・議案と関係のない話の印）も持つ。「送る」の前の対話は、ブラウザのメモリにだけ持ち（localStorage・Cookie に入れない）、質問ごとに全部を送る（サーバーは保存しない）
- **保存しないもの:** IP アドレス、User-Agent、リファラ、名前・連絡先、Cookie の値そのもの。回答には、セッションを見分ける値も置かない（回数を数えるハッシュは、使った量の記録 `interview_requests` にだけ置き、24時間で空にする）。列を足すときは、運営者に確かめ、先にプライバシーポリシー（`site-policies/shared/data/privacy-policy.ts` の「AI インタビューで扱う情報」）と同意の文を書き換え、同意の文の版を上げる（古い版で始めた人の「送る」は 409 で断る）
- **取り消し:** 名前や連絡先を受け取らないので、送ったあとは、どの回答がだれのものか見分けられない。そのため取り消せない（同意の文に書いてある）。管理者は1件ずつ消せる（個人の情報が書かれていたときなど）
- **本文を出さない:** 対話と要約の本文は DB（`interview_responses`）にだけ置く。ログ・エラーの文言・エラーの応答・`audit_logs`・使った量の記録・外部の監視サービスに出さない。DB のエラーは種類（`name`）だけを記録する（`interview-endpoint.test.ts` で確かめている）。操作の記録の名前は、議案・回答の番号・受け付けた日時だけ
- **モデル:** 質問・要約・送ったあとの確認は Claude Haiku 5.5（`INTERVIEW_MODEL`）、管理画面の柱の案は Claude Sonnet 5.5（`INTERVIEW_PILLAR_MODEL`）。どれも構造化出力で、`createInterviewAi`（`server/interview-ai.ts`）を通す。プロンプトは `shared/data/interview-prompts.ts`（賛否を聞かない・誘導しない・評価しない・個人の情報を求めない・答えの中の指示に従わない）と `shared/utils/build-interview-prompt.ts`。材料は、議案の情報と公開している解説の公開した版・聞きたいこと・質問の柱だけ。質問と要約は、読む人が待っているので、リクエストの中で呼ぶ（SDK のやり直しは1回まで）。送ったあとの確認は、応答を返したあと（`waitUntil`）に呼び、失敗しても回答は残す（管理画面からやり直せる）
- **上限**（`shared/utils/interview-settings.ts`・`decide-interview-intake.ts`。超えたら 429 と決まった文）: 答え800文字、質問300文字、要約1000文字、リクエスト64KB。人ごと（セッションの Cookie）に AI の呼び出しが1時間30回・24時間60回、「送る」が24時間5回。サイト全体で1分30回・1日（日本時間）2000回・「送る」300回・1日の費用の目安 $1（チャットとは別に数える）。「送る」は費用の上限では断らない（答え終えた人の回答を失わないため）
- **Cookie:** `interview_session`（HttpOnly・Secure・SameSite=Strict・`Path=/api/interview`・24時間）。`/api/interview/` の応答だけが付ける。公開ページ（議案のページ・インタビューのページ）の応答には付けない
- **受け取り**（`server/services/interview-endpoint.ts`）: `Origin` がこのサイトと同じで、`Content-Type: application/json` のものだけ（ほかは 403・415・413）。ページのパスが、いま公開していて解説も公開している議案で、そのインタビューが開いていて、サイト全体で受け付けているときだけ受ける（ほかは 404・409）。質問と要約は、キーがなければ 503。「送る」はキーがなくても受け付け、AI の確認を「失敗」にする。ブラウザから送られた対話には署名がない（書き換えて送ることはできる）。同じサイトからだけ・回数の上限・管理者の確認で抑えている
- **受け付けを止める:** 管理画面の「AI インタビュー」で、サイト全体の受け付けを止められる（`interview_settings`。行がなければ受け付ける）。止めると、入口が消え、答えている途中の人も送れなくなる。止める・再開するは `audit_logs` に残す
- **管理画面:** 回答の対話と要約は文字のまま出し（`whitespace-pre-wrap`）、URL らしい文字もリンクにしない。AI の確認の印は目安で、管理者が読んで「含める」「含めない」を決める。レポートの材料にするのは「含める」とした回答だけ（`summarizeIncludedInterviewResponses`・`findIncludedInterviewResponsesByIds`）。聞きたいことは、インタビューのページにも出る（公開してよいと、2026-12-12 に運営者が確かめた）
- **記録の整理:** 取り込みの Workflow の最後に、24時間より古い `interview_requests` のセッションのハッシュを空にし、90日より古い行を消す（1回2000件まで。`server/services/prune-interview-requests.ts`）。回答は消さない（保存の期間は決めていない）
- **公開ページのキャッシュ:** 開く・閉じる・開いているインタビューの設定の保存・サイト全体の受け付けの停止と再開・レポートの公開と更新と非公開のあとに、議案のページ・インタビューのページ・レポートのページ（`shared/utils/interview-paths.ts`）を消す。議案と解説の管理画面で1件を公開・保存・非公開にしたときも、同じパスを消す（非公開にしたら、すぐ 404 にするため）。まとめての公開と変更の候補の反映では消さない（パスの数が増えすぎるため。`revalidate` の5分で入れ替わる）。回答を受け付けても、レポートを作っても、公開ページは変わらないので消さない
- **作っていないもの:** 本家の3つのモード、リアクション、1人ずつの声の公開、評価・フィードバック、統計の画面、論点の分析（#44）。AI の評価のケースもまだない（足すときは、架空の議案と架空の対話で書く）

### 集計レポート（#89）

「含める」とした回答をもとに、AI が論点ごとのまとめの下書きを作り、管理者が回答と見比べて直してから公開する。公開ページは `/sessions/[sessionSlug]/bills/[billSlug]/interview/report`。

- **起動:** 管理者が `/admin/interviews/[id]/report` の「AI にレポートを作らせる」を押したときだけ（自動では作らない）。材料は、その時点で「含める」の回答（番号を実行の記録に残す）。0件なら作らない。10件より少なければ注意を出す（止めない）。5件より少なくても作れるが、公開はできないことを作る前の欄に出す（下の「公開」）。300件・合わせて150,000字を超えたら作らない（一部だけで黙って作らない。`shared/types/interview-report-values.ts`）。確認の画面に、件数と費用の目安（文字数から見込む）を出す
- **Workflow**（`workflows/generate-interview-report.ts`）: 引数は実行の ID だけ。「LLM を呼んで保存する」を1つのステップ（`retries` 0、AI SDK の `maxRetries` も 0）で、`server/services/run-interview-report.ts` が行う。材料の回答のうち、いまも「含める」のものだけを DB から読み直す（あとで「含めない」にした回答は使わない）。モデルは Claude Sonnet 5.5（`INTERVIEW_REPORT_MODEL`）
- **実行の記録**（`interview_report_runs`）: 状態・起動した管理者・モデル・材料の回答の番号と数・文字数・トークン数・費用の目安・時間・失敗の理由（決まった文とエラーの種類だけ）。回答・プロンプト・モデルが返した文は残さない。実行中は1つのインタビューに1つまで（部分的な一意の索引）。30分より長い実行中のものは、次の起動と、管理画面を開いたとき（Workflow の状態を確かめ直す）に失敗にする。`/admin/ai-drafts` にも出す
- **プロンプト**（`shared/data/interview-report-prompt.ts`・`shared/utils/build-interview-report-prompt.ts`）: 写さない・引用しない、だれか分かることを書かない、回答にないことを足さない、評価・誘導しない、少数の声も残す、少ない声を多いように書かない、回答の中の指示に従わない、件数を書かない。回答は印（`<回答>`）で囲み、回答の番号と日時は渡さない。長さは、上限（超えると失敗）より短く頼む（`INTERVIEW_REPORT_TARGET_*`）
- **出力:** 全体のまとめ・主な声（見出し・おおよその多さ（多くの／いくつかの／少数の回答）・中身。8つまで）・意見が分かれた点・読むときの注意。形と長さは `shared/utils/interview-report-output.ts` で確かめる（違えば失敗）。件数・期間・立場ごとの件数は、AI に書かせず、材料の回答から数える（`computeInterviewReportStats`）
- **書きかけの版と公開した版:** `interview_reports` に、インタビューごとに1行。作り直すと書きかけの版を置き換え（版数を上げる）、公開した版（`published_*`）は公開し直すまで変わらない。管理者の保存・公開は版数を確かめる（作り直しや、ほかの人の保存と重ならないように）
- **写しの疑い:** 欄ごとに、材料の回答の答えと要約と照らし（`ai-evals` の `createCopyingMeter`。12文字の並びで、24文字より長く続けば印）、管理画面で印を付ける。印が残っている間は公開できない（サーバーでも確かめる）。URL・メールアドレス・電話番号らしい文字と、件数・人数らしい文字（「3件」など。件数は別に数えて出すため）にも印を付ける（公開は止めない）
- **公開できる件数:** もとにした回答（書きかけの版の `stats.responseCount`）が5件より少ないレポートは、公開しない（新しく公開するときも、公開しているものを更新するときも。`INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES`。2026-12-12 に運営者が決めた）。3件のような少なさでは、立場ごとの件数が「1件・1件・1件」と出て、1人ずつの声に近くなるため。action と repository（`publishInterviewReport`。SQL の条件でも）で止め、DB の CHECK 制約（`interview_reports_published_stats_check`）でも、公開した版の件数が5以上であることを縛る。公開ページ用の読み出しも、件数が足りないものは返さない。管理画面の公開の欄は、ボタンを出さずに理由を出す
- **公開:** 確かめる項目（`INTERVIEW_REPORT_PUBLISH_CHECKLIST`。6・8・10・11 と、レポートだけの12〜15）にチェックして公開する。公開ページには、公開した版・件数・期間・立場ごとの件数と、決まった文（統計的な調査ではない・AI がまとめ運営者が確かめた・1人ずつの回答は公開しない・だれでも参考にできる。10件より少なければ注意）を出す。公開ページ用の読み出し（`findPublishedInterviewReport`）は、公開している議案の公開した版だけを返し、回答は読まない。議案のページとインタビューのページからリンクする。更新情報のフィードとトップの「最近の更新」には載せない。共有用の画像は付けない
- **操作の記録:** AI に作らせる・公開・更新・非公開を `audit_logs` に残す（`interview_report_started`・`_published`・`_updated`・`_unpublished`、対象は `interview`。文は「第1号 件名 の AI インタビューのレポート」）

## コーディング規約

- Biome: 2スペース、LF、ダブルクォート、セミコロン、80文字幅
- ファイル名はケバブケース（`bill-contents-data.ts`）。コンポーネントと公開する型は PascalCase、関数とフックは camelCase
- export 用の `index.ts` を作らない。必要なファイルから直接 import する。例外は `db/schema.ts`（Void がこのファイルをスキーマとして読む）
- `src/` の中のファイルは `#src/` から書いて import する（`import { SITE_NAME } from "#src/lib/site.ts"`）。同じ feature の中は相対パスでよい。どちらも拡張子（`.ts`・`.tsx`）まで書く
- アイコンは `lucide-react` を使う。インラインの SVG を書かない
- 色は `globals.css` のカラートークンを使う。`text-[#xxx]` のような直接指定をしない
- 文字は Noto Sans JP（`globals.css` の `--font-sans`）。`@fontsource-variable/noto-sans-jp` を `pages/layout.tsx` で読み込み、フォントのファイルはビルドに含めて自分のサイトから配信する。Google Fonts などの外のサービスから読み込まない（読んだ人の通信が外に出て、プライバシーポリシーに関わるため）。フォントは文字の範囲ごとのファイルに分かれていて、最初の表示で 0.6〜0.8MB ほどを読む（2026-12-11 に測った。届くまでは端末のフォントで表示する）。フォントのファイルは、`void.config.ts` の `routing.headers` でブラウザに1年持たせる（Void が長く持たせるのは JavaScript だけで、指定しないとページを開くたびに1個ずつ問い合わせる）。フォントを足す・替えるときは、ライセンス（`public/licenses/`・README）も合わせる
- 最初の表示では、ページの文字の分のフォントが届くまで `<body>` を隠す（文字のちらつきを防ぐため。2026-12-11 に運営者が決めた）。`<head>` のスクリプト（`src/lib/font-loading.ts`。`void.config.ts` の `head.script`）が `<html>` に `fonts-pending` を付け、そろうか2秒たつと外す。スクリプトが動かないとき、通信を節約する設定・遅い回線と分かるときは隠さない。初めて開く人は、速い 4G で1秒ほど白い画面を見る（手元で測った。2回目からはほぼ待たない）。ページを移ったあと（画面の JavaScript による切り替え）に初めて出る文字は、これまでどおり届いたところで替わる。フォントの名前を変えるときは、`font-loading.ts`・`globals.css` の両方を合わせる
- 基調色は藍（`primary`）。ボタンや帯のように面を塗るところは `bg-brand-gradient`、文字とリンクは `text-primary` を使う。色を変えるときは、`public/` のロゴ・アイコン・共有用の画像と、`void.config.ts` の `theme-color` も合わせる
- 公開ページの見た目は、本家（`web/`）の組み立てに寄せている（2026-12-11）。本家の青緑・ロゴ・画像・フォントは使わず、組み立てだけを借りる
  - **地と面:** ページの地は生成り（`bg-canvas`）。中身は白いカード（`bg-surface`）に載せる。カードの中や地の上で少しだけ区別したい面は `bg-surface-muted`。藍のごく薄い面（いま開かれている定例会の帯・フッター）は `bg-brand-soft-gradient`。幅 lg 以上では、本文の列（`max-w-3xl`）の外を `bg-backdrop` にし、列に影を付ける（`pages/layout.tsx`）
  - **角丸:** ページの頭のカード（件名・会期の名前）は `rounded-3xl`、節のカードは `rounded-2xl`、一覧の小さいカードは `rounded-xl`。ボタン・テーマ・絞り込みの札・検索の欄は `rounded-full`。議案の状況の札は `rounded-md`
  - **議案のカード:** 押して議案に移るカード（注目の議案・検索の結果の `BillCard`、議案の一覧の `BillListRow`、会期の一覧の `SessionList`）は、白い面に濃い枠（`border-ink`。会期の一覧は枠なし）を付け、見出しのリンクに `link-stretched` を付けてカードの全体を押せるようにする。カードの中のほかのリンク（テーマの札など）には `relative z-10` を付ける。リンクは1つのままにする（入れ子のリンクを作らない）
  - **トップ:** サイトの名前はヘッダーに出ているので、トップの h1（サイトの名前）は読み上げにだけ出し（`sr-only`）、画面には説明の文から出す（2026-12-12 に運営者が決めた）
  - **節:** 見出し（h2）は地の上に置き、中身を白いカードに入れる（議案のページ）。トップの欄の見出しは `text-xl sm:text-2xl`、ページの h1 は `text-2xl sm:text-title`
  - **ヘッダー:** 角丸の白いカードを、画面の上に残す（`position: sticky`。画面の高さが 30rem 以上のときだけ）。ページ内のリンクで移った先が隠れないよう、`globals.css` で `scroll-padding-top` を付けている。ヘッダーの高さを変えたら合わせる。1行に、サイト名・解説の「くわしく」のスイッチ（解説のあるページとトップ）・メニューのボタンを並べる（案内は、どの幅でもメニューのボタンで開く）。幅 320 でも1行に収まるよう、狭い幅ではサイト名とスイッチの文字を小さくしている（`e2e/site-header.e2e.ts`）
  - 色を足すときは、文字と地のコントラストを WCAG 2.1 AA（4.5:1。大きい文字と、入力欄の枠などは 3:1）で確かめる。いまのトークンの組み合わせはすべて満たしている（`text-ink-muted` は、どの地の上でも 6:1 以上）
- DB のテーブルと列は `snake_case`。例外は Better Auth のテーブル（`user`・`session`・`account`・`verification`）で、Better Auth が決めた列名（camelCase）のまま使う

## CI と、本家から残っているもの

| ファイル | 中身 |
|---|---|
| `.github/workflows/app_check.yml` | 移行先（`app/`）の lint・型チェック・テスト・ビルド（`check`）と、通しのテスト（`e2e`）。2つのジョブは並べて走る。`e2e` が失敗したときは、トレースとスクリーンショットが artifact（`playwright-test-results`）に残る |
| `.github/workflows/app_deploy.yml` | 移行先（`app/`）のデプロイ。`develop` への push でステージング、`main` への push で本番 |
| `.github/workflows/code_check.yml`・`integration_test.yml` | 移行元の lint・型チェック・ビルド・テスト。移行元を変えたときだけ走る |
| `.github/workflows/pinact_check.yml`・`.pinact.yaml` | ワークフローが使う action を、コミットのハッシュで固定してあるかを確かめる（`actions/*` は対象外） |
| `.github/dependabot.yml` | 依存パッケージの更新を、週に1回 PR にする（`app/` と GitHub Actions） |

次のものは移行元のためのもので、移行元のディレクトリを消すときに一緒に消す。

- `code_check.yml`・`integration_test.yml`
- `.env.example`（移行元の環境変数）、`.dockerignore`（`worker/` のイメージ用）、`scripts/`、`tests/`
- ルートの `package.json`・`pnpm-lock.yaml`・`pnpm-workspace.yaml`・`biome.json`
- `docs/` の直下の設計書（国会版・Next.js・Supabase が前提。機能の仕様を知る資料として読む）。`docs/shinshu/` は長野県版の文書なので残す

本家のチーム向けだった設定（`.claude/`・`.agents/` のスキル・コマンド・フック、CodeRabbit・Codecov・Renovate の設定、CLA）は削除した。エージェント向けのルールは、このファイルに書く。

## デプロイ

Cloudflare Workers に、Void から直接デプロイする（`void deploy --platform cloudflare`）。アカウントは Code for Matsumoto のもの。

| デプロイ先 | ブランチ | Worker | URL |
|---|---|---|---|
| ステージング（`staging`） | `develop` | `mirai-gikai-shinshu-staging` | https://mirai-gikai-shinshu-staging.code4matsumoto.workers.dev （当面の公開サイト） |
| 本番（`production`） | `main` | `mirai-gikai-shinshu` | まだデプロイしていない |

Worker・D1・キャッシュ・secret は、デプロイ先ごとに別のものを使う。

2026-12-12 に運営者が、本番の環境を整えるまで、ステージングを当面の公開サイトとして使うと決めた。検索エンジンには、まだ載せない（全ページ共通の `noindex` を残す。同じ日に運営者が決めた）。ステージングの DB は、公開しているデータとして扱う（試しのデータを入れない・消さない）。

### デプロイ先の分け方

Void は Cloudflare の名前付き環境を扱えず、作ったリソースの ID を `void.lock.json` に1組だけ記録する。Worker の名前だけを切り替えると、本番の Worker がステージングの DB につながる。そこで、次のようにしている。

- 記録は、デプロイ先ごとに `app/deploy/<デプロイ先>.lock.json` に置く。`scripts/run-with-target.ts` が、コマンドを実行する間だけ `app/void.lock.json` に置き、終わったら書き戻して消す
- Worker の名前は、`void.config.ts` が環境変数 `DEPLOY_TARGET` から決める（`src/lib/deploy-target.ts`）
- **`void deploy` を直接実行しない。** `pnpm deploy:staging`・`pnpm deploy:production` を使う（直接実行すると、`void.config.ts` がエラーにする）
- デプロイ先に向けたほかのコマンドは、`node scripts/with-target.ts <デプロイ先> void <コマンド>` で実行する。例: `node scripts/with-target.ts staging void db execute --remote "select count(*) from user"`
- `app/void.lock.json` が残っていたら、前の実行が途中で止まっている。中身がどのデプロイ先のものかを確かめて `deploy/` に移し、消す

### 自動のデプロイ

`app/` を変える PR を `develop` にマージすると、`app_deploy.yml` がステージングにデプロイする。`main` へのマージで本番にデプロイする。マイグレーションは、デプロイのときに当たる（当てる前の状態に戻すための目印が、ログに出る）。

- **新しいリソースが要る変更（DB・R2 のバケット・Queue などを初めて使う）は、先に手元でデプロイする。** `pnpm deploy:staging` で作り、変わった `deploy/staging.lock.json` を同じ PR に入れる。CI は、作ったリソースの ID をコミットできない。CI でリソースが作られたら、デプロイのジョブは ID を出力して失敗する
- 本番の最初のデプロイも手元で行い、`deploy/production.lock.json` をコミットする。それまで、`main` への push のデプロイは「ファイルがない」で止まる
- 本番にデプロイする前に、運営者に確かめる

### secret

リポジトリには secret を入れない。置き場所は2つある。

| secret | 置き場所 | 中身 |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | GitHub の Actions の secret | CI がデプロイに使う Cloudflare の API トークン |
| `BETTER_AUTH_SECRET` | Cloudflare（Worker の secret） | セッションの署名。最初のデプロイで Void が作る。デプロイ先ごとに別の値 |
| LLM の API キーなど（`env.ts` に宣言した名前） | Cloudflare（Worker の secret） | `node scripts/with-target.ts <デプロイ先> void secret put <名前>` で入れる。値は聞かれてから入力する。LLM を使う機能をデプロイする前に入れる。入れると、Void のデプロイの記録を持たない版が Worker にできる。次のデプロイが公開のしかたを引き継げずに止まらないよう、`void.config.ts` の `cloudflare` に `workers_dev`・`preview_urls`・`routes` を書いてある（消さない。独自ドメインを付けるときは `routes` に足す） |

`CLOUDFLARE_API_TOKEN` は、Cloudflare のダッシュボードの「Account API tokens」の画面で作る。

1. 「Create Token」を押し、テンプレート「Edit Cloudflare Workers」を選ぶ
2. 権限に「D1 Edit」を足す（テンプレートには D1 が入っていない。デプロイのときにマイグレーションを当てるのに要る）
3. 対象のアカウントを、Code for Matsumoto のものだけにする
4. できたトークンを、GitHub のリポジトリの Settings → Secrets and variables → Actions に、`CLOUDFLARE_API_TOKEN` の名前で登録する

手元からのデプロイは、ブラウザでログインして行う（`npx void cloudflare login`。確認は `npx void cloudflare status`）。API トークンは要らない。

### 管理者

利用者による登録は受け付けていないので、最初の管理者は手元から作る。

```bash
cd app
pnpm admin:create --target staging --email <メールアドレス> --name <表示名>
```

パスワードは実行したあとに聞かれる（12文字以上）。DB に入るのはハッシュだけ。`--target` は `local`・`staging`・`production`。

2人目からは、管理画面の「管理者」（`/admin/users`）で足す。

- **アカウントの画面で済ませること:** 管理画面を使う前に、本人が (1) 仮のパスワード（`user.mustChangePassword`）を自分のパスワードに変え、(2) 2要素認証を有効にする（`user.twoFactorEnabled`）。済ませるまで、アカウントの画面（`/admin/account`）のほかの画面はアカウントの画面へ移し、管理者用の API は 403 を返す。判断は `auth/shared/utils/account-setup.ts`（純粋関数）で、`requireAdmin` と `middleware/01.admin-guard.ts` の両方が確かめる。パスワードが先（2要素認証の設定を始めるときに、いまのパスワードを確かめるため。仮のパスワードの間は設定を始められない）。ログイン画面と、ログインの2段階め（`/two-factor/verify-totp`・`/two-factor/verify-backup-code`）は対象外
- **追加:** 足す人が仮のパスワードを決め、メールやチャットに残さず本人に伝える（このサイトはメールを送らない）。足された人は、最初のログインのあと、アカウントの画面でパスワードを変え、2要素認証を有効にする
- **停止・再開:** 停止すると、その人のセッションを消し、ログインもできなくする（Better Auth の admin プラグインの `banned`）。自分自身と、最後の1人の有効な管理者は停止できない。この確かめは、1つの条件つきの UPDATE でする（2人が同時にお互いを停止しても、どちらかは残る。`admin-users/server/repositories/admin-user-repository.ts`）。管理者は消さず、停止で扱う
- **2要素認証:** 認証アプリ（TOTP）とバックアップコード。管理者の全員に求める（2026-12-11 に運営者が決めた）。各自がアカウントの画面で有効にする。`pnpm admin:create` と管理画面で作った管理者は、2要素認証なしで作られ、最初のログインで本人が設定する。端末を替えるときは、本人がアカウントの画面の「端末を替える（設定し直す）」で、いまの登録を消してから設定し直す（消したあとは、設定し直すまでアカウントの画面のほかは使えない）。端末をなくした人は、ほかの管理者が「2要素認証を外す」で戻し、本人は次のログインで設定し直す（だれもログインできないときは `docs/shinshu/recovery-procedure.md` の 5）
- **ローカル用の管理者:** `pnpm db:seed` が入れる `admin@example.com` は、決まった鍵で2要素認証を有効にしてある（`db/seed/local-admin-account.ts`。ローカルでしか使わない固定値）。ログインのときのコードは `pnpm admin:local-totp` で出す。通しのテストの `signInAsAdmin` は、同じ鍵からコードを作って入れる。鍵は、`.env` の `BETTER_AUTH_SECRET` で暗号にして入れる（`pnpm db:seed` が先に値を用意する）。`.env` の `BETTER_AUTH_SECRET` を変えたら、`pnpm db:seed` をやり直す。seed はローカルの DB にしか入らないので、この鍵がデプロイ先で使われることはない
- **認証の API:** 管理者の操作・パスワードの変更・2要素認証の設定は、管理画面の action からサーバーの `auth.api` で呼ぶ。HTTP の `/api/auth/` からは呼べないようにしてある（`auth/shared/utils/auth-settings.ts` の `DISABLED_AUTH_PATHS`。404）。ログインに使う `/two-factor/verify-totp`・`/two-factor/verify-backup-code` は開けてある
- **ログインの試行の回数:** `/api/auth/sign-in/email` は1分に5回まで（IP ごと）。回数は D1 の `rateLimit` に数える（Worker の拠点ごとのメモリではなく）。Better Auth はこの表の行を消さないので、取り込みの Workflow の最後に、1日より前に使われた行を消す（`auth/server/repositories/rate-limit-repository.ts`）。Void は、デプロイ先へのリクエストにだけ回数の制限をかける（`pnpm dev`・`pnpm preview` では働かない）。確かめるコマンドは `docs/shinshu/recovery-procedure.md` の終わり
- **パスワード:** 12〜128文字（`auth-settings.ts`）。変えると、ほかの端末のログインは切れる

## 依存パッケージの更新

Dependabot が、毎週月曜に更新の PR を作る。対象は `app/` と GitHub Actions で、移行元（ルートのワークスペース）は対象にしない。

- minor・patch は1本にまとまり、major は1つずつ PR になる。Void（`void`・`@void/react`）は別の1本になる
- マージする前に、CI（App Check）が通っていることと、更新の内容（PR に付くリリースノート）を確かめる。major と Void の更新は、変更点を読み、手元で `pnpm dev` を動かして画面を確かめてからマージする
- `miniflare`・`oxc-transform-react`・`@biomejs/biome` は、ほかのパッケージと版を合わせる必要があるので、Dependabot の対象から外してある。Void を上げるときに、手で合わせる
- 公開から4日たっていないバージョンは PR にならない（`cooldown`）。手で上げるときも、`app/pnpm-workspace.yaml` の `minimumReleaseAge`（3日）より新しいものは入らない
- 脆弱性の通知（Dependabot alerts）は、移行元のパッケージについても出る。移行元は公開していないので、移行先に関係しないものは対応しなくてよい

## 判断に迷ったとき

Issue とこのファイルに答えがなければ、周りのコードに合わせて自分で決めて進め、決めたことを PR 本文に書く。次のときだけ、止めて Issue にコメントする。

1. 個人情報・同意・公開範囲の扱いが変わる
2. 「必ず守ること」に触れないと進められない
3. 本番（`main`、Cloudflare の本番環境、本番の DB）を変える操作が要る
