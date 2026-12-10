import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./auth-settings.ts";

/**
 * フォームの、新しいパスワードの欄の検証。前後の空白も、パスワードの一部として扱う
 * （trim しない。ログインのときと同じ値にするため）。
 */
export function newPasswordField(label: string) {
  return z
    .string({ error: `${label}を入れてください` })
    .min(MIN_PASSWORD_LENGTH, {
      error: `${label}は${MIN_PASSWORD_LENGTH}文字以上にしてください`,
    })
    .max(MAX_PASSWORD_LENGTH, {
      error: `${label}は${MAX_PASSWORD_LENGTH}文字までにしてください`,
    });
}

/** いまのパスワード（確かめるための入力）の欄の検証。 */
export const currentPasswordField = z
  .string({ error: "いまのパスワードを入れてください" })
  .min(1, { error: "いまのパスワードを入れてください" })
  .max(MAX_PASSWORD_LENGTH, {
    error: "いまのパスワードを確かめてください",
  });
