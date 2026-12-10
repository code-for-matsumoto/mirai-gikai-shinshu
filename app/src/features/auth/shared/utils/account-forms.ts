import { z } from "zod";
import { currentPasswordField, newPasswordField } from "./password-field.ts";

/**
 * アカウントの画面（/admin/account）のフォームの検証。
 */

export const changePasswordFormSchema = z
  .object({
    currentPassword: currentPasswordField,
    newPassword: newPasswordField("新しいパスワード"),
    newPasswordConfirm: z.string({
      error: "新しいパスワードをもう一度入れてください",
    }),
  })
  .superRefine((value, ctx) => {
    if (value.newPassword !== value.newPasswordConfirm) {
      ctx.addIssue({
        code: "custom",
        path: ["newPasswordConfirm"],
        message: "2回の入力が一致しません",
      });
    }
    if (value.newPassword === value.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "いまと違うパスワードにしてください",
      });
    }
  });

/** パスワードだけを確かめる操作（2要素認証を始める・外す・バックアップコードを作り直す）。 */
export const confirmPasswordFormSchema = z.object({
  password: currentPasswordField,
});

/**
 * 認証アプリのコード。空白とハイフンを除いた6桁の数字にする
 * （アプリによっては「123 456」のように区切って見せるため）。
 */
export const totpCodeFormSchema = z.object({
  code: z.preprocess(
    (value) =>
      typeof value === "string" ? value.replace(/[\s-]/g, "") : value,
    z
      .string({ error: "認証アプリの6桁のコードを入れてください" })
      .regex(/^[0-9]{6}$/, {
        error: "認証アプリの6桁のコードを入れてください",
      })
  ),
});
