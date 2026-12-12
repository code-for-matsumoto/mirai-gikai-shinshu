import { parseReportablePagePath } from "#src/features/error-reports/shared/utils/report-page-path.ts";

/*
 * AI チャットを出すページと、答えの材料の種類（2026-12-12 に運営者が決めた。本家と同じく、
 * 公開ページのどこからでも質問できるようにする）。ブラウザ（入力欄を出すか・質問の例）と、
 * API（材料を選ぶ）の両方で使う。
 *
 * - 議案のページ: その議案の情報・解説（あれば）・用語集を材料にする
 * - そのほかの公開ページ（トップ・会期・テーマ・用語集 など）: このサイトの説明・注目の議案・
 *   いちばん新しい定例会・用語集を材料にする
 * - 管理画面・プレビュー・API・共有用の画像と、AI インタビューのページでは出さない
 *   （インタビューは、画面の下に自分の入力欄を持つため）
 */

export type ChatPage =
  | { kind: "bill"; sessionSlug: string; billSlug: string }
  | { kind: "site" };

const EXCLUDED_PATTERNS = [
  /^\/admin(?:\/|$)/,
  /^\/api(?:\/|$)/,
  /^\/preview(?:\/|$)/,
  /^\/og(?:\/|$)/,
  /\/interview(?:\/|$)/,
];

/**
 * 整えたパス（クエリと # を落としたもの）から、チャットの材料の種類を決める。
 * チャットを出さないページは null。
 */
export function parseChatPagePath(path: string): ChatPage | null {
  if (!path.startsWith("/")) {
    return null;
  }
  if (EXCLUDED_PATTERNS.some((pattern) => pattern.test(path))) {
    return null;
  }
  const bill = parseReportablePagePath(path);
  if (bill) {
    return {
      kind: "bill",
      sessionSlug: bill.sessionSlug,
      billSlug: bill.billSlug,
    };
  }
  return { kind: "site" };
}
