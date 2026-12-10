import { describe, expect, it } from "vitest";
import { buildSampleRosterContent } from "../../../../../db/seed/sample-roster.ts";
import { hashRosterContent, stableStringify } from "./roster-content-hash.ts";

describe("stableStringify", () => {
  it("キーの順に関係なく同じ文字列にし、undefined のキーを落とす", () => {
    expect(
      stableStringify({ b: 1, a: [{ d: null, c: "x" }], e: undefined })
    ).toBe('{"a":[{"c":"x","d":null}],"b":1}');
    expect(stableStringify({ a: 1, b: 2 })).toBe(
      stableStringify({ b: 2, a: 1 })
    );
  });
});

describe("hashRosterContent", () => {
  const content = buildSampleRosterContent();

  it("同じ中身なら同じハッシュ（64桁の16進）", async () => {
    const hash = await hashRosterContent(content);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashRosterContent(structuredClone(content))).toBe(hash);
  });

  it("slug だけが違っても、同じハッシュ", async () => {
    const renamed = structuredClone(content);
    renamed.members[0].slug = "other-slug";
    expect(await hashRosterContent(renamed)).toBe(
      await hashRosterContent(content)
    );
  });

  it("所属が変われば、違うハッシュ", async () => {
    const moved = structuredClone(content);
    moved.members[0].factionRole = null;
    expect(await hashRosterContent(moved)).not.toBe(
      await hashRosterContent(content)
    );
  });
});
