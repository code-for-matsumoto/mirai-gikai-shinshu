import { describe, expect, test } from "vitest";
import { isActiveAdmin } from "./is-active-admin.ts";

describe("isActiveAdmin", () => {
  test("管理者で、停止されていなければ true", () => {
    expect(isActiveAdmin({ role: "admin", banned: false })).toBe(true);
    // scripts/create-admin.ts で作った行は、banned が空のこともある。
    expect(isActiveAdmin({ role: "admin", banned: null })).toBe(true);
    expect(isActiveAdmin({ role: "admin" })).toBe(true);
  });

  test("停止された管理者は false", () => {
    expect(isActiveAdmin({ role: "admin", banned: true })).toBe(false);
  });

  test("管理者でなければ false", () => {
    expect(isActiveAdmin({ role: "user", banned: false })).toBe(false);
    expect(isActiveAdmin({ role: null })).toBe(false);
    expect(isActiveAdmin({})).toBe(false);
  });
});
