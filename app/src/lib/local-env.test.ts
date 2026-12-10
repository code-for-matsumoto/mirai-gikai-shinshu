import { describe, expect, it } from "vitest";
import { appendEnvLine, hasEnvKey, readEnvValue } from "./local-env.ts";

describe("readEnvValue", () => {
  it("キーの行の値を返す", () => {
    expect(readEnvValue("FOO=1\nKEY=abc\n", "KEY")).toBe("abc");
    expect(readEnvValue("export KEY = abc ", "KEY")).toBe("abc");
    expect(readEnvValue("FOO=1\r\nKEY=a=b", "KEY")).toBe("a=b");
  });

  it("引用符で囲んだ値は、引用符を外す", () => {
    expect(readEnvValue('KEY="abc"', "KEY")).toBe("abc");
    expect(readEnvValue("KEY='abc'", "KEY")).toBe("abc");
  });

  it("同じキーが何度も出るときは、最後の行を使う", () => {
    expect(readEnvValue("KEY=old\nKEY=new\n", "KEY")).toBe("new");
  });

  it("コメントの行と、名前が前方一致するだけの行は読まない", () => {
    expect(readEnvValue("# KEY=abc", "KEY")).toBeNull();
    expect(readEnvValue("KEY_OLD=abc", "KEY")).toBeNull();
    expect(readEnvValue("", "KEY")).toBeNull();
  });
});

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
