import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseExplanationMarkdown } from "../../shared/utils/explanation-markdown.ts";
import { MarkdownContent } from "./markdown-content.tsx";

function render(markdown: string): string {
  return renderToStaticMarkup(
    <MarkdownContent blocks={parseExplanationMarkdown(markdown)} />
  );
}

describe("MarkdownContent", () => {
  it("見出し・箇条書き・表・リンクを HTML の要素にする", () => {
    const html = render(
      "## 見出し\n\n- [用語集](/glossary)\n\n| a | b |\n|---|---|\n| 1 | 2 |"
    );
    expect(html).toContain("<h4");
    expect(html).toContain("<ul");
    expect(html).toContain('<a href="/glossary"');
    expect(html).toContain("<table");
    expect(html).toContain('<th scope="col"');
  });

  it("本文に書いた HTML は、要素にならず文字として出る", () => {
    const html = render(
      [
        "<script>alert(1)</script>",
        "",
        '<iframe src="https://example.com"></iframe>',
        "",
        '段落の中の <img src=x onerror="alert(1)"> と <a href="javascript:alert(1)">リンク</a>',
        "",
        "<style>body{display:none}</style>",
      ].join("\n")
    );
    expect(html).not.toMatch(/<script|<iframe|<img|<style|<a /i);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;iframe");
    // 要素の属性に、イベントの処理（onerror など）が付いていない。
    expect(html).not.toMatch(/<[^>]*\son[a-z]+=/i);
  });

  it("javascript: などのリンクは出さない", () => {
    const html = render(
      "[a](javascript:alert(1)) [b](JAVASCRIPT:alert(1)) [c](data:text/html,x) [d](vbscript:x) <javascript:alert(1)>"
    );
    expect(html).not.toContain("href");
  });
});
