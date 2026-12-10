import { describe, expect, it } from "vitest";
import { billListQuerySchema, toBillListQuery } from "./bill-list-query.ts";

describe("billListQuerySchema", () => {
  it("会期・公開の状態・種類を読む", () => {
    expect(
      billListQuerySchema.parse({
        session: "3",
        status: "draft",
        kind: "budget",
      })
    ).toEqual({ session: 3, status: "draft", kind: "budget" });
  });

  it("注目の議案だけ（featured=1）を読む", () => {
    expect(billListQuerySchema.parse({ featured: "1" })).toEqual({
      featured: "1",
    });
    expect(toBillListQuery({ featured: "1" })).toEqual({ featured: "1" });
  });

  it("空と読めない値は、絞らないにする", () => {
    expect(
      billListQuerySchema.parse({
        session: "",
        status: "secret",
        kind: "x",
        featured: "yes",
      })
    ).toEqual({});
    expect(billListQuerySchema.parse({})).toEqual({});
  });
});

describe("toBillListQuery", () => {
  it("指定のある項目だけを文字列にする", () => {
    expect(toBillListQuery({ session: 3, status: "published" })).toEqual({
      session: "3",
      status: "published",
    });
    expect(toBillListQuery({})).toEqual({});
  });
});
