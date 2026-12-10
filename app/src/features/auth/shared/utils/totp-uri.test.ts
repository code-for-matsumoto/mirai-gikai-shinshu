import { describe, expect, it } from "vitest";
import { groupSecret, readTotpSecret } from "./totp-uri.ts";

describe("readTotpSecret", () => {
  it("otpauth の URI から、鍵を取り出す", () => {
    expect(
      readTotpSecret(
        "otpauth://totp/Example:me%40example.com?secret=jbswy3dpehpk3pxp&issuer=Example&digits=6&period=30"
      )
    ).toBe("JBSWY3DPEHPK3PXP");
  });

  it("鍵がない・Base32 でない・otpauth でないときは null", () => {
    expect(readTotpSecret("otpauth://totp/Example?issuer=Example")).toBeNull();
    expect(readTotpSecret("otpauth://totp/Example?secret=abc!")).toBeNull();
    expect(readTotpSecret("https://example.com/?secret=JBSW")).toBeNull();
    expect(readTotpSecret("not a uri")).toBeNull();
  });
});

describe("groupSecret", () => {
  it("4文字ずつに区切る", () => {
    expect(groupSecret("JBSWY3DPEHPK3PXPAB")).toBe("JBSW Y3DP EHPK 3PXP AB");
  });
});
