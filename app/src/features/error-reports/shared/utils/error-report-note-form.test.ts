import { describe, expect, it } from "vitest";
import { errorReportNoteFormSchema } from "./error-report-note-form.ts";

describe("errorReportNoteFormSchema", () => {
  it("改行をそろえ、空ならメモを消す（null）", () => {
    expect(errorReportNoteFormSchema.parse({ note: " 確かめた\r\n " })).toEqual(
      { note: "確かめた" }
    );
    expect(errorReportNoteFormSchema.parse({ note: "  " })).toEqual({
      note: null,
    });
    expect(errorReportNoteFormSchema.parse({})).toEqual({ note: null });
  });

  it("1000文字より長いメモは断る", () => {
    expect(
      errorReportNoteFormSchema.safeParse({ note: "あ".repeat(1001) }).success
    ).toBe(false);
  });
});
