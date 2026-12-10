import type { RosterContent } from "../types/roster-content.ts";

/** キーの順に関係なく、同じ値なら同じ文字列になる JSON。 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * 版の中身のハッシュ（SHA-256 の16進）。同じ内容の版を作り直さないために使う。
 * slug は前の版から決まる値なので入れない。ページの更新日も入れない
 * （中身が同じで更新日だけ変わったときに、新しい下書きを作らないため）。
 */
export async function hashRosterContent(
  content: RosterContent
): Promise<string> {
  const normalized = {
    ...content,
    members: content.members.map(({ slug: _slug, ...member }) => member),
  };
  const bytes = new TextEncoder().encode(stableStringify(normalized));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}
