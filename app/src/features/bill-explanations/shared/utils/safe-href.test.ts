import { describe, expect, it } from "vitest";
import { toSafeHref } from "./safe-href.ts";

describe("toSafeHref", () => {
  it("https・http・mailto の URL を通す", () => {
    expect(toSafeHref("https://www.pref.nagano.lg.jp/gikai/")).toBe(
      "https://www.pref.nagano.lg.jp/gikai/"
    );
    expect(toSafeHref("http://example.com/a")).toBe("http://example.com/a");
    expect(toSafeHref("mailto:info@example.com")).toBe(
      "mailto:info@example.com"
    );
  });

  it("サイトの中のパスとページの中のアンカーを通す", () => {
    expect(toSafeHref("/glossary#kaketsu")).toBe("/glossary#kaketsu");
    expect(toSafeHref("#detail")).toBe("#detail");
    expect(toSafeHref("  /about ")).toBe("/about");
  });

  it("スクリプトを動かせるスキームを通さない", () => {
    for (const href of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
    ]) {
      expect(toSafeHref(href), href).toBeNull();
    }
  });

  it("ほかのサイトに飛ぶ // や、相対のパス、空のものを通さない", () => {
    expect(toSafeHref("//evil.example.com/")).toBeNull();
    expect(toSafeHref("/\\evil.example.com/")).toBeNull();
    expect(toSafeHref("foo/bar")).toBeNull();
    expect(toSafeHref("")).toBeNull();
    expect(toSafeHref("   ")).toBeNull();
  });
});
