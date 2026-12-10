import { z } from "zod";
import { newPasswordField } from "#src/features/auth/shared/utils/password-field.ts";

/**
 * 管理者の画面（/admin/users）のフォームの検証。
 */

export const createAdminFormSchema = z.object({
  name: z
    .string({ error: "表示名を入れてください" })
    .trim()
    .min(1, { error: "表示名を入れてください" })
    .max(50, { error: "表示名は50文字までにしてください" }),
  // Better Auth は、ログインのときにメールアドレスを小文字にして探す。
  email: z
    .string({ error: "メールアドレスを入れてください" })
    .trim()
    .toLowerCase()
    .pipe(
      z
        .email({ error: "メールアドレスの形を確かめてください" })
        .max(254, { error: "メールアドレスが長すぎます" })
    ),
  temporaryPassword: newPasswordField("仮のパスワード"),
});

/** 1人の管理者に対する操作（停止・再開・2要素認証を外す）。 */
export const targetAdminFormSchema = z.object({
  userId: z
    .string({ error: "対象の管理者が分かりません" })
    .min(1, { error: "対象の管理者が分かりません" })
    .max(100),
});

/** ほかの管理者の仮のパスワードを設定し直す。 */
export const resetAdminPasswordFormSchema = targetAdminFormSchema.extend({
  temporaryPassword: newPasswordField("仮のパスワード"),
});
