import { describe, expect, it } from "vitest";
import {
  charWidth,
  ELLIPSIS,
  fitShareImageTitle,
  normalizeTitle,
  SHARE_IMAGE_TITLE_RULES,
  SHARE_IMAGE_TITLE_WIDTH,
  wrapTitle,
} from "./fit-share-image-title.ts";

function widthOf(line: string): number {
  return Array.from(line).reduce((sum, char) => sum + charWidth(char), 0);
}

describe("charWidth", () => {
  it("漢字・かな・全角の数字と括弧は1字分", () => {
    for (const char of ["県", "あ", "ア", "３", "（", "）", "「", "髙", "𠮷"]) {
      expect(charWidth(char)).toBe(1);
    }
  });

  it("半角の文字は、幅に応じて全角より狭く見積もる", () => {
    expect(charWidth("W")).toBe(0.95);
    expect(charWidth("A")).toBe(0.72);
    expect(charWidth("3")).toBe(0.72);
    expect(charWidth("a")).toBe(0.6);
    expect(charWidth("-")).toBe(0.6);
    expect(charWidth(" ")).toBe(0.3);
    expect(charWidth("ｱ")).toBe(0.6);
  });
});

describe("normalizeTitle", () => {
  it("改行と続いた空白を1つの空白にし、前後を除く", () => {
    expect(normalizeTitle("  長野県\n手数料 \t 条例  ")).toBe(
      "長野県 手数料 条例"
    );
  });
});

describe("wrapTitle", () => {
  it("1行に入る文字数で分ける", () => {
    expect(wrapTitle("あいうえおかきくけこ", 4)).toEqual([
      "あいうえ",
      "おかきく",
      "けこ",
    ]);
  });

  it("閉じ括弧と句読点を、行の頭に置かない", () => {
    // 5字目の「）」が次の行の頭に来るので、前の「３」と一緒に送る。
    expect(wrapTitle("予算第３）案です", 4)).toEqual([
      "予算第",
      "３）案で",
      "す",
    ]);
    expect(wrapTitle("ああああ、いい", 4)).toEqual(["あああ", "あ、いい"]);
  });

  it("開き括弧を、行の末尾に置かない", () => {
    expect(wrapTitle("あいう（あい", 4)).toEqual(["あいう", "（あい"]);
  });

  it("どの行も、1行の幅を超えない", () => {
    const title =
      "長野県の事務処理の特例に関する条例の一部を改正する条例案（第１号）及び長野県手数料徴収条例の一部を改正する条例案について";
    for (const line of wrapTitle(title, 15.5)) {
      expect(widthOf(line)).toBeLessThanOrEqual(15.5);
    }
  });
});

describe("fitShareImageTitle", () => {
  it("短い件名は、いちばん大きい文字にする", () => {
    const fitted = fitShareImageTitle(
      "令和８年度長野県一般会計補正予算（第３号）案"
    );
    expect(fitted.fontSize).toBe(64);
    expect(fitted.lines).toHaveLength(2);
    expect(fitted.truncated).toBe(false);
    expect(fitted.lines.join("")).toBe(
      "令和８年度長野県一般会計補正予算（第３号）案"
    );
  });

  it("長くなるほど文字を小さくし、行を増やす", () => {
    const sizes = [10, 30, 45, 70, 100].map(
      (length) => fitShareImageTitle("県".repeat(length)).fontSize
    );
    expect(sizes).toEqual([64, 64, 56, 48, 42]);
  });

  it("60文字を超える件名も、省略せずに入る", () => {
    const title =
      "長野県の事務処理の特例に関する条例の一部を改正する条例案及び長野県手数料徴収条例の一部を改正する条例案についての意見書（第１号）";
    expect(Array.from(title).length).toBeGreaterThan(60);
    const fitted = fitShareImageTitle(title);
    expect(fitted.truncated).toBe(false);
    expect(fitted.lines.join("")).toBe(title);
    const rule = SHARE_IMAGE_TITLE_RULES.find(
      ({ fontSize }) => fontSize === fitted.fontSize
    );
    expect(fitted.lines.length).toBeLessThanOrEqual(rule?.maxLines ?? 0);
  });

  it("入りきらない件名は、最後の行の末尾を「…」にする", () => {
    const fitted = fitShareImageTitle("県".repeat(300));
    const smallest = SHARE_IMAGE_TITLE_RULES.at(-1);
    expect(fitted.fontSize).toBe(smallest?.fontSize);
    expect(fitted.lines).toHaveLength(smallest?.maxLines ?? 0);
    expect(fitted.truncated).toBe(true);
    const lastLine = fitted.lines.at(-1) ?? "";
    expect(lastLine.endsWith(ELLIPSIS)).toBe(true);
    expect(widthOf(lastLine)).toBeLessThanOrEqual(
      SHARE_IMAGE_TITLE_WIDTH / fitted.fontSize
    );
  });

  it("「…」の前に、句読点や開き括弧を残さない", () => {
    // 最後の行の末尾が「（」になる長さにする。
    const fitted = fitShareImageTitle(
      `${"県".repeat(116)}（${"県".repeat(50)}`
    );
    expect(fitted.lines.at(-1)).toMatch(/県…$/);
  });

  it("半角の英数字が入っても、行の幅を超えない", () => {
    const fitted = fitShareImageTitle(
      "長野県DX推進計画2026の策定について（Wi-Fi環境の整備を含む）長野県DX推進計画2026の策定について"
    );
    for (const line of fitted.lines) {
      expect(widthOf(line)).toBeLessThanOrEqual(
        SHARE_IMAGE_TITLE_WIDTH / fitted.fontSize
      );
    }
  });

  it("規則が空ならエラーにする", () => {
    expect(() => fitShareImageTitle("県", [])).toThrow();
  });
});
