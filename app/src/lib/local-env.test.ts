import { describe, expect, it } from "vitest";
import { appendEnvLine, hasEnvKey } from "./local-env.ts";

describe("hasEnvKey", () => {
  it("キーの行があれば true", () => {
    expect(
      hasEnvKey("FOO=1\nBETTER_AUTH_SECRET=abc\n", "BETTER_AUTH_SECRET")
    ).toBe(true);
    expect(
      hasEnvKey("export BETTER_AUTH_SECRET = abc", "BETTER_AUTH_SECRET")
    ).toBe(true);
    expect(
      hasEnvKey("FOO=1\r\nBETTER_AUTH_SECRET=abc", "BETTER_AUTH_SECRET")
    ).toBe(true);
  });

  it("コメントの行と、名前が前方一致するだけの行は数えない", () => {
    expect(hasEnvKey("# BETTER_AUTH_SECRET=abc", "BETTER_AUTH_SECRET")).toBe(
      false
    );
    expect(hasEnvKey("BETTER_AUTH_SECRET_OLD=abc", "BETTER_AUTH_SECRET")).toBe(
      false
    );
    expect(hasEnvKey("", "BETTER_AUTH_SECRET")).toBe(false);
  });
});

describe("appendEnvLine", () => {
  it("空のときは、その行だけにする", () => {
    expect(appendEnvLine("", "KEY", "v")).toBe("KEY=v\n");
  });

  it("最後の行が改行で終わっていなければ、改行を補う", () => {
    expect(appendEnvLine("FOO=1", "KEY", "v")).toBe("FOO=1\nKEY=v\n");
    expect(appendEnvLine("FOO=1\n", "KEY", "v")).toBe("FOO=1\nKEY=v\n");
  });
});
