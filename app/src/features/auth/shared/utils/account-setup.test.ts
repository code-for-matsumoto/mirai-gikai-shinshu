import { describe, expect, it } from "vitest";
import {
  accountSetupNotice,
  accountSetupRefusal,
  buildAccountSetupChecklist,
  findPendingAccountSetup,
} from "./account-setup.ts";

describe("findPendingAccountSetup", () => {
  it("2要素認証を有効にしていて、仮のパスワードでなければ、済ませることはない", () => {
    expect(
      findPendingAccountSetup({
        mustChangePassword: false,
        twoFactorEnabled: true,
      })
    ).toBeNull();
  });

  it("2要素認証を有効にしていなければ、有効にすることを求める", () => {
    expect(
      findPendingAccountSetup({
        mustChangePassword: false,
        twoFactorEnabled: false,
      })
    ).toBe("enable_two_factor");
  });

  it("値がない（null・undefined）ときは、有効にしていないものとして扱う", () => {
    expect(
      findPendingAccountSetup({
        mustChangePassword: null,
        twoFactorEnabled: null,
      })
    ).toBe("enable_two_factor");
    expect(findPendingAccountSetup({})).toBe("enable_two_factor");
  });

  it("仮のパスワードのままなら、2要素認証より先に、パスワードを変えることを求める", () => {
    expect(
      findPendingAccountSetup({
        mustChangePassword: true,
        twoFactorEnabled: false,
      })
    ).toBe("change_password");
    // 2要素認証を有効にしたまま、仮のパスワードを設定し直された人も、パスワードを変える。
    expect(
      findPendingAccountSetup({
        mustChangePassword: true,
        twoFactorEnabled: true,
      })
    ).toBe("change_password");
  });
});

describe("accountSetupNotice・accountSetupRefusal", () => {
  it("済ませることごとに、知らせと API の断りの文を返す", () => {
    expect(accountSetupNotice("change_password")).toBe("must_change_password");
    expect(accountSetupNotice("enable_two_factor")).toBe(
      "must_enable_two_factor"
    );
    expect(accountSetupRefusal("change_password")).toMatch(/パスワード/);
    expect(accountSetupRefusal("enable_two_factor")).toMatch(/2要素認証/);
  });
});

describe("buildAccountSetupChecklist", () => {
  it("済ませることがなければ空", () => {
    expect(
      buildAccountSetupChecklist({
        mustChangePassword: false,
        twoFactorEnabled: true,
      })
    ).toEqual([]);
  });

  it("仮のパスワードの人には、パスワードの変更と2要素認証を、この順で出す", () => {
    expect(
      buildAccountSetupChecklist({
        mustChangePassword: true,
        twoFactorEnabled: false,
      })
    ).toEqual([
      { step: "change_password", done: false },
      { step: "enable_two_factor", done: false },
    ]);
  });

  it("2要素認証が済んでいれば、済みとして出す", () => {
    expect(
      buildAccountSetupChecklist({
        mustChangePassword: true,
        twoFactorEnabled: true,
      })
    ).toEqual([
      { step: "change_password", done: false },
      { step: "enable_two_factor", done: true },
    ]);
  });

  it("パスワードを変えたあとは、2要素認証だけを出す", () => {
    expect(
      buildAccountSetupChecklist({
        mustChangePassword: false,
        twoFactorEnabled: false,
      })
    ).toEqual([{ step: "enable_two_factor", done: false }]);
  });
});
