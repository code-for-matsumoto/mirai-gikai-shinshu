import { describe, expect, it } from "vitest";
import { decodeHtml, detectCharset } from "./decode-html.ts";

const encoder = new TextEncoder();
/** 「長野」を Shift_JIS にしたもの。 */
const NAGANO_SHIFT_JIS = [0x92, 0xb7, 0x96, 0xec];

function shiftJisPage(meta: string): Uint8Array {
  const head = encoder.encode(`<html><head>${meta}</head><body>`);
  const tail = encoder.encode("</body></html>");
  return new Uint8Array([...head, ...NAGANO_SHIFT_JIS, ...tail]);
}

describe("detectCharset", () => {
  it("Content-Type の charset を先に見る", () => {
    const bytes = encoder.encode('<meta charset="utf-8">');
    expect(detectCharset(bytes, "text/html; charset=Shift_JIS")).toBe(
      "shift_jis"
    );
  });

  it("Content-Type になければ <meta> を見る", () => {
    expect(
      detectCharset(encoder.encode('<meta charset="utf-8" />'), "text/html")
    ).toBe("utf-8");
    expect(
      detectCharset(
        encoder.encode(
          '<meta http-equiv="Content-Type" content="text/html; charset=EUC-JP">'
        ),
        null
      )
    ).toBe("euc-jp");
  });

  it("どこにもなければ UTF-8", () => {
    expect(detectCharset(encoder.encode("<p>本文</p>"), null)).toBe("utf-8");
  });
});

describe("decodeHtml", () => {
  it("UTF-8 のページを読む", () => {
    const result = decodeHtml(
      encoder.encode('<meta charset="utf-8"><h1>令和8年</h1>'),
      "text/html"
    );
    expect(result).toEqual({
      ok: true,
      value: '<meta charset="utf-8"><h1>令和8年</h1>',
    });
  });

  it("Shift_JIS のページを、宣言に従って読む", () => {
    const result = decodeHtml(
      shiftJisPage('<meta charset="Shift_JIS">'),
      "text/html"
    );
    expect(result.ok && result.value).toContain("長野");
  });

  it("扱えない文字コードは、読めなかったとして返す", () => {
    const result = decodeHtml(
      encoder.encode("<p>x</p>"),
      "text/html; charset=x-unknown-charset"
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "unsupported_charset",
        where: "x-unknown-charset",
        message: "文字コード「x-unknown-charset」を扱えない",
      },
    });
  });
});
