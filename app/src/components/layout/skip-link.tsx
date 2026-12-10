/** 本文（`<main>`）の id。スキップリンクの行き先。 */
export const MAIN_CONTENT_ID = "main-content";

/**
 * 「本文へスキップ」のリンク。キーボードで最初に Tab を押したときに止まり、
 * ヘッダーの案内を飛ばして本文に移る。ふだんは隠し、フォーカスしたときだけ出す。
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface focus:px-4 focus:py-2 focus:text-primary focus:underline focus:shadow"
    >
      本文へスキップ
    </a>
  );
}
