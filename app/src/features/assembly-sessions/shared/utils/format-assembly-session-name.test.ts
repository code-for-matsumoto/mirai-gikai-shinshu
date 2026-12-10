import { describe, expect, it } from "vitest";
import {
  formatAssemblySessionName,
  formatAssemblySessionNumber,
} from "./format-assembly-session-name.ts";

describe("formatAssemblySessionName", () => {
  it("定例会を「令和8年11月定例会」の形にする", () => {
    expect(
      formatAssemblySessionName({ kind: "regular", year: 2026, month: 11 })
    ).toBe("令和8年11月定例会");
  });

  it("臨時会を「令和8年1月臨時会」の形にする", () => {
    expect(
      formatAssemblySessionName({ kind: "extraordinary", year: 2026, month: 1 })
    ).toBe("令和8年1月臨時会");
  });

  it("元号の変わった月は、新しい元号の元年にする", () => {
    expect(
      formatAssemblySessionName({ kind: "extraordinary", year: 2019, month: 5 })
    ).toBe("令和元年5月臨時会");
    expect(
      formatAssemblySessionName({ kind: "regular", year: 2019, month: 2 })
    ).toBe("平成31年2月定例会");
  });

  it("元号に直せない年は西暦で表す", () => {
    expect(
      formatAssemblySessionName({ kind: "regular", year: 1900, month: 6 })
    ).toBe("1900年6月定例会");
  });
});

describe("formatAssemblySessionNumber", () => {
  it("「第446回」の形にする", () => {
    expect(formatAssemblySessionNumber(446)).toBe("第446回");
  });
});
