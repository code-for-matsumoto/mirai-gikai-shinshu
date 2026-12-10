import { describe, expect, it } from "vitest";
import {
  comparePetitionNumbers,
  formatPetitionNumber,
  parsePetitionNumber,
} from "./petition-number.ts";
import { formatPetitionSlug, parsePetitionSlug } from "./petition-slug.ts";

describe("formatPetitionSlug・parsePetitionSlug", () => {
  it("区分と受理番号から作り、元に戻せる", () => {
    expect(formatPetitionSlug({ kind: "seigan", number: 16 })).toBe("sei-16");
    expect(formatPetitionSlug({ kind: "chinjo", number: 740 })).toBe(
      "chin-740"
    );
    expect(parsePetitionSlug("sei-16")).toEqual({ kind: "seigan", number: 16 });
    expect(parsePetitionSlug("chin-740")).toEqual({
      kind: "chinjo",
      number: 740,
    });
  });

  it("知らない区分・0・頭の0・大文字は読まない", () => {
    expect(parsePetitionSlug("governor-1")).toBeNull();
    expect(parsePetitionSlug("sei-0")).toBeNull();
    expect(parsePetitionSlug("sei-016")).toBeNull();
    expect(parsePetitionSlug("SEI-16")).toBeNull();
    expect(parsePetitionSlug("sei")).toBeNull();
  });
});

describe("parsePetitionNumber", () => {
  it("請第N号・陳第N号を読む（全角の数字と空白も）", () => {
    expect(parsePetitionNumber("請第16号")).toEqual({
      kind: "seigan",
      number: 16,
    });
    expect(parsePetitionNumber("陳第 733号")).toEqual({
      kind: "chinjo",
      number: 733,
    });
    expect(parsePetitionNumber("陳第７４０号")).toEqual({
      kind: "chinjo",
      number: 740,
    });
  });

  it("議案の番号や、読めない文字は null", () => {
    expect(parsePetitionNumber("第1号")).toBeNull();
    expect(parsePetitionNumber("議第1号")).toBeNull();
    expect(parsePetitionNumber("請第0号")).toBeNull();
    expect(parsePetitionNumber("")).toBeNull();
  });

  it("表示の形に戻せる", () => {
    expect(formatPetitionNumber({ kind: "chinjo", number: 740 })).toBe(
      "陳第740号"
    );
  });
});

describe("comparePetitionNumbers", () => {
  it("請願を先に、区分の中は番号の順に並べる", () => {
    const items = [
      { kind: "chinjo" as const, number: 2 },
      { kind: "seigan" as const, number: 9 },
      { kind: "chinjo" as const, number: 1 },
    ];
    expect([...items].sort(comparePetitionNumbers)).toEqual([
      { kind: "seigan", number: 9 },
      { kind: "chinjo", number: 1 },
      { kind: "chinjo", number: 2 },
    ]);
  });
});
