import { describe, expect, it } from "vitest";
import {
  formatAssemblySessionName,
  formatAssemblySessionNumber,
  parseAssemblySessionName,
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

describe("parseAssemblySessionName", () => {
  it("定例会と臨時会の名前を、種別・年・月に分ける", () => {
    expect(parseAssemblySessionName("令和8年11月定例会")).toEqual({
      kind: "regular",
      year: 2026,
      month: 11,
    });
    expect(parseAssemblySessionName("令和8年1月臨時会")).toEqual({
      kind: "extraordinary",
      year: 2026,
      month: 1,
    });
  });

  it("元年と全角の数字を読む", () => {
    expect(parseAssemblySessionName("令和元年５月臨時会")).toEqual({
      kind: "extraordinary",
      year: 2019,
      month: 5,
    });
  });

  it("名前の形でなければ null", () => {
    expect(parseAssemblySessionName("令和8年11月定例会提出分")).toBeNull();
    expect(parseAssemblySessionName("これまでの定例会等の状況")).toBeNull();
    expect(parseAssemblySessionName("令和8年13月定例会")).toBeNull();
  });
});
