import { describe, expect, it } from "vitest";
import {
  formatAssemblySessionSlug,
  parseAssemblySessionSlug,
} from "./assembly-session-slug.ts";

describe("formatAssemblySessionSlug", () => {
  it("西暦の年・2桁の月・種別をつなぐ", () => {
    expect(
      formatAssemblySessionSlug({ kind: "regular", year: 2026, month: 11 })
    ).toBe("2026-11-regular");
    expect(
      formatAssemblySessionSlug({ kind: "extraordinary", year: 2026, month: 1 })
    ).toBe("2026-01-extraordinary");
  });
});

describe("parseAssemblySessionSlug", () => {
  it("識別子を種別・年・月に戻す", () => {
    expect(parseAssemblySessionSlug("2026-11-regular")).toEqual({
      kind: "regular",
      year: 2026,
      month: 11,
    });
    expect(parseAssemblySessionSlug("2026-01-extraordinary")).toEqual({
      kind: "extraordinary",
      year: 2026,
      month: 1,
    });
  });

  it("作った識別子は、元に戻る", () => {
    const term = { kind: "regular", year: 2019, month: 6 } as const;
    expect(parseAssemblySessionSlug(formatAssemblySessionSlug(term))).toEqual(
      term
    );
  });

  it.each([
    "2026-11",
    "2026-13-regular",
    "2026-00-regular",
    "2026-11-special",
    "2026-1-regular",
    "r8-11-regular",
    "2026-11-regular/",
    "",
  ])("読めない識別子 %s は null", (slug) => {
    expect(parseAssemblySessionSlug(slug)).toBeNull();
  });
});
