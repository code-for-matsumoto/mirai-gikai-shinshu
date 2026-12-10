# みらい議会＠長野県

長野県議会の議案や審議の内容を、暮らしの視点でわかりやすく伝えるための市民向けサイトです。

> [!IMPORTANT]
> **これは政党チームみらいが運営しているものではありません。**
> 市民団体 [Code for Matsumoto](https://github.com/code-for-matsumoto) の有志が運営する非公式のサイトで、長野県および長野県議会の公式情報でもありません。

## このリポジトリについて

- **fork 元**: [team-mirai/mirai-gikai](https://github.com/team-mirai/mirai-gikai)（チームみらいが開発・公開している「みらい議会」。本家サービスは <https://gikai.team-mir.ai/>）
- **fork した日**: 2026-12-08（本家 `develop` の `3201562e` 時点）
- **ライセンス**: [AGPL-3.0](./LICENSE)（本家と同じ）。本家の [Fork ガイドライン](./FORK_GUIDELINES.md) に従います
- **運営**: Code for Matsumoto

### 本家からの改変

AGPL-3.0 第5条 (a) に基づき、改変の内容と日付をここに記録します。

| 日付 | 内容 |
|---|---|
| 2026-12-08 | fork。README に fork 元と運営主体を明記（コードは本家と同一） |
| 2026-12-08 | 本家向けのデプロイ用ワークフロー（Vercel・Cloud Run・Supabase プレビュー）と CODEOWNERS を削除。開発ルール（`AGENTS.md`）を長野県版向けに書き直し |
| 2026-12-08 | 移行先のアプリの土台を `app/` に追加（Void（Hono + React + Vite）、Cloudflare D1、Better Auth、Cloudflare Workflows）。本家のコード（`web/`・`admin/` など）は、移し終えるまで参照用に残す |
| 2026-12-10 | 本家のチーム向けの開発用の設定（`.claude/`・`.agents/`、CodeRabbit・Codecov・Renovate の設定）と CLA を削除。`SECURITY.md` の報告先をこのリポジトリに変更 |
| 2026-12-10 | 移行先のアプリのロゴ・基調色・共有用の画像を独自のものにし、「このサイトについて」のページを追加（[Fork ガイドライン](./FORK_GUIDELINES.md)への対応） |
| 2026-12-10 | 移行先のアプリを Cloudflare Workers にデプロイする仕組みを追加（ステージングと本番を分ける設定、GitHub Actions、管理者を作るスクリプト） |
| 2026-12-10 | 移行先のアプリに、長野県議会の用語集のページ（`/glossary`）を追加。県議会のしくみの入門と、議案の番号・議決の結果などの解説 |
| 2026-12-10 | 移行先のアプリに、利用規約・プライバシーポリシー・免責事項・編集方針・訂正の履歴のページ（`/terms`・`/privacy`・`/disclaimer`・`/editorial-policy`・`/corrections`）を追加（文面は運営者の確認前の案）。フッターのリンクを整理 |
| 2026-12-10 | 移行先のアプリに、LLM を Cloudflare AI Gateway 経由で呼ぶ土台を追加（Vercel AI SDK と OpenAI・Anthropic のプロバイダ。本家の Vercel AI Gateway・Langfuse は使わない） |
| 2026-12-10 | 移行先のアプリに、ブラウザでの通しのテスト（Playwright）とアクセシビリティの自動点検（axe）を追加し、GitHub Actions に載せる。本文へスキップするリンク、キーボード操作のときのフォーカスの枠、入力欄の枠のコントラスト、ログインのエラーの読み上げを改善 |
| 2026-12-10 | 長野県議会サイトから会期と議案を取り込む仕組みを追加（1日2回の定期実行、取得記録、公開済みの議案の「変更の候補」） |
| 2026-12-10 | 移行先のアプリに、公開ページ（トップ、定例会・臨時会の一覧 `/sessions`、会期ごとの議案の一覧 `/sessions/<会期>`、議案の詳細 `/sessions/<会期>/bills/<議案>`）を追加。種類と結果での絞り込み、審議の流れの表示。トップから疎通確認の記録の表示を外す |
| 2026-12-10 | 移行先のアプリに管理画面を追加（変更の候補の確認とまとめての反映、取り込みの手動実行と記録、会期と議案の一覧・編集・公開） |
| 2026-12-10 | 移行先のアプリに、議案と会期のページごとの共有用の画像（`/og/sessions/...`。件名入り、藍の配色）を追加。Cloudflare Browser Run で描き、エッジキャッシュに載せる |
| 2026-12-11 | 移行先のアプリの管理画面のトップに、取り込みの状態（失敗・長く完了していない・続けて読めないページ・止まっている可能性のある実行）を出す。`/api/health` が DB まで確かめるようにし、古い取得の記録を消す処理と、復旧の手順（`docs/shinshu/recovery-procedure.md`）を追加 |
| 2026-12-11 | 長野県議会サイトから会派・議員・委員会の名簿を取り込む仕組み（1日1回、時点つきの版を管理者が確かめて公開）と、公開ページ（会派の一覧 `/factions`、議員の一覧 `/members`、議員のページ `/members/<議員>`、委員会の一覧 `/committees`）、管理画面の「名簿」を追加 |
| 2026-12-11 | 移行先のアプリに、議案の解説（「ふつう」と「くわしく」）を追加。管理画面での編集、公開の前に確かめる項目つきの公開、公開の履歴、URL を知っている人だけが見られるプレビュー。公開ページでの段階の切り替え、出典の一覧と作り手（AI の下書きか）の表示。訂正の記録をコードからデータベースに移し、管理画面から足せるようにして、議案のページにも出す |
| 2026-12-11 | 移行先のアプリの管理画面に、管理者の一覧・追加・停止・再開、自分のパスワードの変更、2要素認証（認証アプリの TOTP とバックアップコード）、操作の記録（管理者の操作と議案の公開・非公開）を追加。ログインの試行の回数の制限を DB に数えるようにする |

今後、次の改変を予定しています。

- 対象を国会から長野県議会に変更（定例会、知事提出・議員提出議案、請願・陳情、一般質問、会派など）
- 技術スタックを Next.js / Supabase / Vercel から Void（Hono + React + Vite）/ Cloudflare Workers / D1 / R2 に変更
- サービス名称、ロゴ、カラーテーマ、画像の差し替え

### ブランチ

| ブランチ | 用途 |
|---|---|
| `develop` | 開発用（既定ブランチ） |
| `main` | 本番用 |

## 本家から引き継いだ手順

以下は本家の README の内容です。技術スタックの移行が済むまでは、この手順で本家と同じ構成が動きます。

## セットアップ

```bash
# Supabaseの起動
npx supabase start

# 環境変数の設定（必要に応じて.envの内容を変更してください）
cp .env.example .env

# パッケージインストール
pnpm install

# SupabaseのDB初期化, 開発用シードデータのセットアップ
pnpm db:reset

# サーバー起動
pnpm dev
```

## マイグレーション

```bash
# マイグレーションファイル生成
npx supabase migration new マイグレーション名

# マイグレーション実行 & 型ファイル更新
pnpm db:migrate
```

## Adminユーザーの作成

1. Supabase Studio上で Authentication > Add User からユーザーを作成
2. Supabase Studio上で以下のSQLを実行

```sql
UPDATE auth.users
SET raw_app_meta_data = raw_app_meta_data || '{"roles": ["admin"]}'::jsonb
WHERE email = '<1で作成したユーザーのemail>';
```

> [!NOTE]
> ローカル開発環境では、`pnpm seed`（`pnpm db:reset` からも実行されます）によって `email: admin@example.com, password: admin123456` のAdminユーザーが作成されます。
> このAdminユーザーは `SUPABASE_URL` が localhost を指している場合のみ作成され、ホスト環境（staging・preview ブランチ等）には作成されません。
> メールアドレス・パスワードを変えたい場合は `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` を設定してください。

## Fork して独自サービスを運営する場合

本リポジトリを fork して独自にサービスを運営する場合は、[Fork ガイドライン](./FORK_GUIDELINES.md) を確認してください。本家サービスとの混同防止のため、ロゴ・カラー・サービス名称などの変更が必要です。
