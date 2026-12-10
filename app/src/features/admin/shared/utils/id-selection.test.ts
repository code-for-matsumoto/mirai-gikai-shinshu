import { describe, expect, it } from "vitest";
import {
  idSelectionSchema,
  sessionIdSchema,
  singleIdSchema,
} from "./id-selection.ts";

const schema = idSelectionSchema("議案を選んでください");

describe("idSelectionSchema", () => {
  it("文字列の ID を数にし、重なりを除く", () => {
    expect(schema.parse({ ids: ["3", "1", "3"] })).toEqual({ ids: [3, 1] });
  });

  it("何も選んでいなければ、渡した文言のエラーにする", () => {
    for (const input of [{}, { ids: [] }]) {
      const result = schema.safeParse(input);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].message).toBe("議案を選んでください");
    }
  });

  it("数でない ID を弾く", () => {
    expect(schema.safeParse({ ids: ["abc"] }).success).toBe(false);
    expect(schema.safeParse({ ids: ["-1"] }).success).toBe(false);
  });
});

describe("singleIdSchema・sessionIdSchema", () => {
  it("文字列の ID を数にする", () => {
    expect(singleIdSchema.parse({ id: "12" })).toEqual({ id: 12 });
    expect(sessionIdSchema.parse({ sessionId: "4" })).toEqual({ sessionId: 4 });
    expect(singleIdSchema.safeParse({ id: "" }).success).toBe(false);
  });
});
