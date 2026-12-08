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
- 移行先のディレクトリ構成は、Void の最小構成を作る Issue で決める。決まったらこのファイルに書く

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

移行元（本家の構成）のコマンド。移行先のコマンドは、Void の最小構成ができたら書き足す。

```bash
pnpm install
pnpm dev         # web・admin を起動（Supabase のローカル起動が必要）
pnpm lint        # Biome（format + lint）
pnpm typecheck
pnpm test
```

## 設計の指針

本家から引き継ぐ考え方。移行先でも同じにする。

- **feature ごとに分ける。** `features/<feature>/` の下を `server/`・`client/`・`shared/` に分ける
- **DB に触るコードは repository に集める。** 画面やハンドラから直接クエリを書かない。枠組み（Void）に依存しない関数にして、枠組みを替えても使えるようにする
- **外部に依存しない計算・変換・判定は純粋関数に切り出す。** `utils/` に置き、同じ階層に `*.test.ts` を書く
- **モックは最小限にする。** テストしたいロジックを純粋関数に切り出してからテストする。LLM などの外部 API は、インターフェースを定義して差し替える
- **LLM は Vercel AI SDK（`ai`）で呼ぶ。** `void/ai` を主経路にしない（構造化出力とツール呼び出しの仕組みがないため）
- **公開ページの応答に `Set-Cookie` を付けない。** エッジキャッシュが効かなくなる。匿名セッションは、チャットやインタビューを始めた時点で API から発行する

## コーディング規約

- Biome: 2スペース、LF、ダブルクォート、セミコロン、80文字幅
- ファイル名はケバブケース（`bill-contents-data.ts`）。コンポーネントと公開する型は PascalCase、関数とフックは camelCase
- export 用の `index.ts` を作らない。必要なファイルから直接 import する
- アイコンは `lucide-react` を使う。インラインの SVG を書かない
- 色は `globals.css` のカラートークンを使う。`text-[#xxx]` のような直接指定をしない
- DB のテーブルと列は `snake_case`

## 本家から残っている設定

次のものは本家のチーム向けで、このリポジトリではまだ整理していない。従わなくてよい。

- `.claude/`・`.agents/` のスキルとコマンド（Linear 連携、スクリーンショットの R2 アップロード、Codex レビュー、`/deploy` など）
- `.coderabbit.yml`、`codecov.yml`、`renovate.json`、`REVIEW.md`、`CLA.md`、`SECURITY.md`
- `docs/` の設計書（国会版・Next.js・Supabase が前提。機能の仕様を知る資料として読む）

## 判断に迷ったとき

Issue とこのファイルに答えがなければ、周りのコードに合わせて自分で決めて進め、決めたことを PR 本文に書く。次のときだけ、止めて Issue にコメントする。

1. 個人情報・同意・公開範囲の扱いが変わる
2. 「必ず守ること」に触れないと進められない
3. 本番（`main`、Cloudflare の本番環境、本番の DB）を変える操作が要る
