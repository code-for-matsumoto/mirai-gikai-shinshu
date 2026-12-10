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
| `pages/` | 画面。`*.tsx` と、`loader`・`action`・`head`・`revalidate` を書く `*.server.ts` の組。`pages/admin/` が管理画面 |
| `routes/` | API。`routes/api/health.ts` が `/api/health` になる。管理者用の API は `routes/api/admin/` に置く |
| `middleware/` | すべてのリクエストにかかる処理。`01.admin-guard.ts` が `/admin` と `/api/admin` を管理者だけに絞る |
| `workflows/` | Cloudflare Workflows |
| `db/` | `schema/<まとまり>.ts`（テーブルの定義）、`schema.ts`（`schema/` をまとめて export する）、`migrations/`、`seed.ts` |
| `auth.ts` | Better Auth の設定。ログインできるのは管理者だけ |
| `src/features/<feature>/` | 機能ごとのコード（下の表） |
| `src/components/` | 複数の feature で使う部品。`layout/`（ヘッダー・フッター）と `ui/`（ボタンなどの汎用の部品） |
| `src/lib/` | 共通の定数と型（`site.ts`、`database.ts`） |
| `src/styles/` | `globals.css`（カラートークン） |
| `public/` | そのまま配信するファイル。ロゴのマーク（`logo-mark.svg`）、`apple-touch-icon.png`、共有用の画像（`ogp.png`） |
| `src/test-utils/` | テストの道具（`create-test-db.ts`） |
| `.void/` | Void が生成するファイルと、ローカルの DB。コミットしない |

feature の中は、動く場所で分ける。要るものだけ作る。

| 場所 | 中身 |
|---|---|
| `server/repositories/` | DB の読み書き |
| `server/services/` | 複数の repository や外部の API をまたぐ処理 |
| `server/` の直下 | 上のどちらでもないサーバー側の関数（`auth/server/require-admin.ts` など） |
| `client/components/`・`client/hooks/` | React のコンポーネントとフック |
| `shared/utils/`・`shared/types/` | サーバーでもブラウザでも使う純粋関数と型 |

`smoke-check`（テーブル・Workflow・画面の「疎通確認の記録」）は、土台が動くことを確かめるための仮のもので、この構成の例にもなっている。実データの機能を入れたら削除する。

### Void を使うときの注意

- Void の使い方は、`app/node_modules/void/docs/` のドキュメントを読む。入っているバージョンに合っている
- `pages/`・`routes/`・`workflows/` などの規約ディレクトリに、テストや部品のファイルを置かない。ルートとして扱われる。`src/` に置く
- 管理者用の画面は `/admin` の下、API は `/api/admin` の下に置く。この2つは `middleware/01.admin-guard.ts` が管理者だけに絞る（ログインしていなければ、画面はログイン画面に移し、API は 401 を返す。管理者でなければ 403）
- そのうえで、管理画面の `loader` と `action`、管理者用の API のハンドラは、先頭で `requireAdmin(c)` を呼ぶ（`src/features/auth/server/require-admin.ts`）。ミドルウェアの対象から外れても守られるようにするため
- 管理画面は `void.config.ts` の `routing.revalidate` でキャッシュしない設定にしてある
- `void/db` の `db` は、`pages/`・`routes/`・`workflows/` で import して、repository に引数で渡す
- 公開ページは `*.server.ts` で `export const revalidate = <秒>` を指定する。値は数値をそのまま書く（`60 * 5` のような式は無視される）。内容を更新する action では、`void/isr` の `revalidate({ paths })` でキャッシュを消す
- エッジキャッシュは、ローカル（`pnpm dev`・`pnpm preview`）では働かない。デプロイ先で確かめる
- `db/schema/` か `auth.ts` を変えたら、`pnpm db:generate` でマイグレーションを作ってコミットする。Better Auth のテーブルも同じマイグレーションに入る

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
- secret・API キーをリポジトリに入れない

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
pnpm lint         # Biome（format + lint）。pnpm lint:fix で直せるものを直す
pnpm typecheck
pnpm test         # ローカルの DB は使わない（テストの中で D1 を作る）
pnpm build
pnpm db:generate  # スキーマか認証の設定を変えたあと、マイグレーションを作る
```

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
- **モックは最小限にする。** テストしたいロジックを純粋関数に切り出してからテストする。LLM などの外部 API は、インターフェースを定義して差し替える
- **LLM は Vercel AI SDK（`ai`）で呼ぶ。** `void/ai` を主経路にしない（構造化出力とツール呼び出しの仕組みがないため）
- **公開ページの応答に `Set-Cookie` を付けない。** エッジキャッシュが効かなくなる。匿名セッションは、チャットやインタビューを始めた時点で API から発行する

## コーディング規約

- Biome: 2スペース、LF、ダブルクォート、セミコロン、80文字幅
- ファイル名はケバブケース（`bill-contents-data.ts`）。コンポーネントと公開する型は PascalCase、関数とフックは camelCase
- export 用の `index.ts` を作らない。必要なファイルから直接 import する。例外は `db/schema.ts`（Void がこのファイルをスキーマとして読む）
- `src/` の中のファイルは `#src/` から書いて import する（`import { SITE_NAME } from "#src/lib/site.ts"`）。同じ feature の中は相対パスでよい。どちらも拡張子（`.ts`・`.tsx`）まで書く
- アイコンは `lucide-react` を使う。インラインの SVG を書かない
- 色は `globals.css` のカラートークンを使う。`text-[#xxx]` のような直接指定をしない
- 基調色は藍（`primary`）。ボタンや帯のように面を塗るところは `bg-brand-gradient`、文字とリンクは `text-primary` を使う。色を変えるときは、`public/` のロゴ・アイコン・共有用の画像と、`void.config.ts` の `theme-color` も合わせる
- DB のテーブルと列は `snake_case`。例外は Better Auth のテーブル（`user`・`session`・`account`・`verification`）で、Better Auth が決めた列名（camelCase）のまま使う

## CI と、本家から残っているもの

| ファイル | 中身 |
|---|---|
| `.github/workflows/app_check.yml` | 移行先（`app/`）の lint・型チェック・テスト・ビルド |
| `.github/workflows/code_check.yml`・`integration_test.yml` | 移行元の lint・型チェック・ビルド・テスト。移行元を変えたときだけ走る |
| `.github/workflows/pinact_check.yml`・`.pinact.yaml` | ワークフローが使う action を、コミットのハッシュで固定してあるかを確かめる（`actions/*` は対象外） |
| `.github/dependabot.yml` | 依存パッケージの更新を、週に1回 PR にする（`app/` と GitHub Actions） |

次のものは移行元のためのもので、移行元のディレクトリを消すときに一緒に消す。

- `code_check.yml`・`integration_test.yml`
- `.env.example`（移行元の環境変数）、`.dockerignore`（`worker/` のイメージ用）、`scripts/`、`tests/`
- ルートの `package.json`・`pnpm-lock.yaml`・`pnpm-workspace.yaml`・`biome.json`
- `docs/` の設計書（国会版・Next.js・Supabase が前提。機能の仕様を知る資料として読む）

本家のチーム向けだった設定（`.claude/`・`.agents/` のスキル・コマンド・フック、CodeRabbit・Codecov・Renovate の設定、CLA）は削除した。エージェント向けのルールは、このファイルに書く。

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
