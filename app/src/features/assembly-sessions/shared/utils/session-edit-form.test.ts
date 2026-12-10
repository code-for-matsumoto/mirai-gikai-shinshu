import { describe, expect, it } from "vitest";
import { sessionEditFormSchema } from "./session-edit-form.ts";

const VALID = {
  kind: "regular",
  year: "2026",
  month: "11",
  sessionNumber: "",
  openedOn: "2026-11-26",
  closedOn: "2026-12-11",
  sourceUrl: " https://www.pref.nagano.lg.jp/gikai/example.html ",
};

function issuesOf(input: unknown) {
  const result = sessionEditFormSchema.safeParse(input);
  if (result.success) {
    throw new Error("通ってしまった");
  }
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join("."), issue.message])
  );
}

describe("sessionEditFormSchema", () => {
  it("フォームの文字列を、数と null にして受け付ける", () => {
    expect(sessionEditFormSchema.parse(VALID)).toEqual({
      kind: "regular",
      year: 2026,
      month: 11,
      sessionNumber: null,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: "https://www.pref.nagano.lg.jp/gikai/example.html",
    });
    expect(
      sessionEditFormSchema.parse({ ...VALID, sessionNumber: "446" })
        .sessionNumber
    ).toBe(446);
  });

  it("閉会日が開会日より前なら弾く", () => {
    expect(issuesOf({ ...VALID, closedOn: "2026-11-01" })).toEqual({
      closedOn: "閉会日は開会日と同じか、それより後にしてください",
    });
  });

  it("範囲の外の年・月・回次と、暦にない日付を弾く", () => {
    expect(
      Object.keys(
        issuesOf({
          ...VALID,
          year: "1900",
          month: "13",
          sessionNumber: "0",
          openedOn: "2026-11-31",
        })
      ).sort()
    ).toEqual(["month", "openedOn", "sessionNumber", "year"]);
    expect(issuesOf({ ...VALID, sessionNumber: "第446回" })).toEqual({
      sessionNumber: "回次は数で入れてください",
    });
  });
});
