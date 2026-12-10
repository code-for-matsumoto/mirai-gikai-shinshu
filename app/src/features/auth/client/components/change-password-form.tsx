import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { MIN_PASSWORD_LENGTH } from "../../shared/utils/auth-settings.ts";

/** 自分のパスワードを変えるフォーム。変えると、ほかの端末のログインは切れる。 */
export function ChangePasswordForm({ email }: { email: string }) {
  return (
    <ActionForm
      action="/admin/account?changePassword"
      label="パスワードの変更"
      fields={["currentPassword", "newPassword", "newPasswordConfirm"]}
      resetOnSuccess
      className="space-y-4 rounded border border-line p-4"
    >
      {/* パスワードの管理ツールが、どのアカウントのパスワードかを見分けるため。 */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <TextField
        id="current-password"
        name="currentPassword"
        label="いまのパスワード"
        type="password"
        defaultValue=""
        required
        autoComplete="current-password"
        hint="仮のパスワードでログインしたときは、仮のパスワードを入れます。"
      />
      <TextField
        id="new-password"
        name="newPassword"
        label="新しいパスワード"
        type="password"
        defaultValue=""
        required
        autoComplete="new-password"
        hint={`${MIN_PASSWORD_LENGTH}文字以上。ほかのサービスと同じものにしないでください。`}
      />
      <TextField
        id="new-password-confirm"
        name="newPasswordConfirm"
        label="新しいパスワード（もう一度）"
        type="password"
        defaultValue=""
        required
        autoComplete="new-password"
      />
      <SubmitButton variant="primary">パスワードを変える</SubmitButton>
    </ActionForm>
  );
}
