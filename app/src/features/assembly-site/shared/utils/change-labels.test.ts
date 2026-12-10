import { describe, expect, it } from "vitest";
import { formatChangeValue } from "./change-labels.ts";

describe("formatChangeValue", () => {
  it("日付を和暦に、結果を県議会の語にする", () => {
    expect(formatChangeValue("decidedOn", "2026-12-11")).toBe(
      "令和8年12月11日"
    );
    expect(formatChangeValue("result", "passed_as_is")).toBe("原案可決");
  });

  it("空は「（なし）」、そのほかはそのまま", () => {
    expect(formatChangeValue("result", null)).toBe("（なし）");
    expect(formatChangeValue("title", "件名")).toBe("件名");
    expect(formatChangeValue("result", "unknown_value")).toBe("unknown_value");
  });
});
