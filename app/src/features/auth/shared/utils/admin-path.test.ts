import { describe, expect, it } from "vitest";
import {
  getAdminPathKind,
  isAllowedBeforePasswordChange,
} from "./admin-path.ts";

describe("getAdminPathKind", () => {
  it.each([
    "/admin",
    "/admin/",
    "/admin/bills",
    "/admin/bills/123/edit",
  ])("%s は管理者だけの画面", (pathname) => {
    expect(getAdminPathKind(pathname)).toBe("page");
  });

  it.each([
    "/api/admin",
    "/api/admin/",
    "/api/admin/users",
  ])("%s は管理者だけの API", (pathname) => {
    expect(getAdminPathKind(pathname)).toBe("api");
  });

  it.each([
    "/",
    "/bills/123",
    "/api/health",
    "/api/auth/sign-in/email",
    "/administrator",
    "/admins",
    "/api/administrator",
  ])("%s は誰でも見られる", (pathname) => {
    expect(getAdminPathKind(pathname)).toBeNull();
  });

  it("ログイン画面は誰でも見られる", () => {
    expect(getAdminPathKind("/admin/login")).toBeNull();
    expect(getAdminPathKind("/admin/login/")).toBeNull();
  });

  it("ログイン画面の下のパスは管理者だけ", () => {
    expect(getAdminPathKind("/admin/login/extra")).toBe("page");
  });

  it("大文字や余分なスラッシュが混ざっていても管理者だけ", () => {
    expect(getAdminPathKind("/Admin")).toBe("page");
    expect(getAdminPathKind("/ADMIN/bills")).toBe("page");
    expect(getAdminPathKind("//admin//bills")).toBe("page");
    expect(getAdminPathKind("/API/Admin/users")).toBe("api");
  });
});

describe("isAllowedBeforePasswordChange", () => {
  it.each([
    "/admin/account",
    "/admin/account/",
    "/ADMIN/Account",
  ])("%s は、仮のパスワードのままでも開ける", (pathname) => {
    expect(isAllowedBeforePasswordChange(pathname)).toBe(true);
  });

  it.each([
    "/admin",
    "/admin/users",
    "/admin/accounts",
    "/admin/account/x",
  ])("%s は、パスワードを変えるまで開けない", (pathname) => {
    expect(isAllowedBeforePasswordChange(pathname)).toBe(false);
  });
});
