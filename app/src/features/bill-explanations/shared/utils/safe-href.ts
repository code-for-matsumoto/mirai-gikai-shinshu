/**
 * 解説の本文のリンクの行き先として、通してよいものか確かめる。通せないときは null。
 *
 * 通すのは次のものだけ（決めたもの以外は通さない）。
 * - https:・http:・mailto: の URL
 * - サイトの中のパス（`/glossary#kaketsu` のように / で始まるもの。`//` で始まるものは除く）
 * - ページの中のアンカー（`#` で始まるもの）
 *
 * javascript:・data:・vbscript: などや、相対のパス（`foo/bar`）は通さない。
 * ブラウザは URL の中のタブや改行を無視するので（`java\tscript:`）、
 * URL として読んだあとのスキームで確かめる。
 */
const ALLOWED_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

export function toSafeHref(raw: string): string | null {
  const href = raw.trim();
  if (href === "") {
    return null;
  }
  // 制御文字（タブ・改行を含む）と、バックスラッシュが入ったものは通さない。
  // biome-ignore lint/suspicious/noControlCharactersInRegex: 制御文字を探すため
  if (/[\u0000-\u001f\u007f\\]/.test(href)) {
    return null;
  }
  if (href.startsWith("#")) {
    return href;
  }
  if (href.startsWith("/")) {
    return href.startsWith("//") ? null : href;
  }
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    return null;
  }
  // 書いたものの頭が、読んだスキームと同じであること（念のため）。
  if (!href.toLowerCase().startsWith(url.protocol)) {
    return null;
  }
  return href;
}
