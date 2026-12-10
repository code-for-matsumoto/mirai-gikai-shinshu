import { describe, expect, it } from "vitest";
import { childElements, parseXml, textContent } from "./parse-xml.ts";

// フィードの XML のテストに使う読み取りが、整形式でないものを見逃さないことを確かめる。

describe("parseXml", () => {
  it("宣言・属性・実体参照・自己終了の要素を読む", () => {
    const root = parseXml(
      '<?xml version="1.0" encoding="utf-8"?>\n<a x="1 &amp; 2"><b>&lt;&#x1F600;&#65;</b><c/></a>\n'
    );
    expect(root.name).toBe("a");
    expect(root.attributes.x).toBe("1 & 2");
    expect(textContent(childElements(root, "b")[0])).toBe("<😀A");
    expect(childElements(root, "c")).toHaveLength(1);
  });

  it.each([
    ["実体参照でない &", "<a>A & B</a>"],
    ["文字の中の <", "<a>1 < 2</a>"],
    ["閉じタグが合わない", "<a><b></a></b>"],
    ["閉じていない", "<a><b></b>"],
    ["根が2つ", "<a></a><b></b>"],
    ["制御文字", "<a>\u0001</a>"],
    ["使えない文字の参照", "<a>&#1;</a>"],
    ["定義されていない実体参照", "<a>&nbsp;</a>"],
    ["属性の値の <", '<a x="<"></a>'],
    ["属性が2つ", '<a x="1" x="2"></a>'],
    ["引用符のない属性", "<a x=1></a>"],
  ])("%s は読めない", (_label, xml) => {
    expect(() => parseXml(xml)).toThrow();
  });
});
