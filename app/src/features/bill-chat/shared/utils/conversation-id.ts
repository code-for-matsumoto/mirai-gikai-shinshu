/**
 * 会話のまとまりの鍵（UUID v4）を作る。ブラウザが会話ごとに1つ作り、メモリにだけ持つ。
 * 同じページでの続きの質問を、管理画面で1つの会話として見るためだけに使う。
 * crypto.randomUUID は、https でないページ（手元の確かめなど）で使えないことがあるので、
 * getRandomValues から作る。
 */
export function createConversationId(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (
    bytes
  ) => crypto.getRandomValues(bytes)
): string {
  const bytes = random(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
