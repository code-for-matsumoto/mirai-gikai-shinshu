import { describe, expect, it } from "vitest";
import {
  describeCodeStepError,
  describePasswordStepError,
} from "./sign-in-errors.ts";

describe("describePasswordStepError", () => {
  it("誤ったパスワードと、知らないメールアドレスを区別しない", () => {
    const wrong = describePasswordStepError({
      status: 401,
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
    expect(wrong).toContain("ログインできませんでした");
    expect(describePasswordStepError({ status: 401 })).toBe(wrong);
  });

  it("回数の制限と、停止された管理者は、それと分かるように出す", () => {
    expect(describePasswordStepError({ status: 429 })).toContain(
      "しばらく受け付けません"
    );
    expect(
      describePasswordStepError({ status: 403, code: "BANNED_USER" })
    ).toContain("停止されています");
  });
});

describe("describeCodeStepError", () => {
  it("コードの誤りは、同じ画面で入れ直せる", () => {
    expect(describeCodeStepError({ code: "INVALID_CODE" })).toMatchObject({
      restart: false,
    });
    expect(
      describeCodeStepError({ code: "INVALID_BACKUP_CODE" })
    ).toMatchObject({ restart: false });
  });

  it("時間切れ・間違えすぎ・ロックは、最初からやり直す", () => {
    for (const code of [
      "INVALID_TWO_FACTOR_COOKIE",
      "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
      "ACCOUNT_TEMPORARILY_LOCKED",
    ]) {
      expect(describeCodeStepError({ code }).restart, code).toBe(true);
    }
  });
});
