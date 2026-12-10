/**
 * `.env` の中身に、`<key>=` で始まる行があるかどうか。
 * `export <key>=` の形と、前後の空白も認める。コメントの行は数えない。
 */
export function hasEnvKey(content: string, key: string): boolean {
  return content.split(/\r?\n/).some((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("#")) {
      return false;
    }
    const withoutExport = trimmed.replace(/^export\s+/, "");
    return new RegExp(`^${escapeRegExp(key)}\\s*=`).test(withoutExport);
  });
}

/**
 * `.env` の中身の末尾に `<key>=<value>` の行を足す。
 * 最後の行が改行で終わっていなければ、改行を補う。
 */
export function appendEnvLine(
  content: string,
  key: string,
  value: string
): string {
  const separator = content === "" || content.endsWith("\n") ? "" : "\n";
  return `${content}${separator}${key}=${value}\n`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
