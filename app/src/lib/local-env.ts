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
 * `.env` の中身から、`<key>=` の行の値を読む。なければ null。
 * 同じキーが何度も出るときは、最後の行を使う。値を囲む引用符（" か '）は外す。
 * 値は表示しない（呼ぶ側も、ログに出さない）。
 */
export function readEnvValue(content: string, key: string): string | null {
  const pattern = new RegExp(`^${escapeRegExp(key)}\\s*=(.*)$`);
  let value: string | null = null;
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("#")) {
      continue;
    }
    const match = pattern.exec(trimmed.replace(/^export\s+/, ""));
    if (match) {
      value = unquote(match[1].trim());
    }
  }
  return value;
}

function unquote(value: string): string {
  const first = value.at(0);
  if (
    value.length >= 2 &&
    (first === '"' || first === "'") &&
    value.at(-1) === first
  ) {
    return value.slice(1, -1);
  }
  return value;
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
