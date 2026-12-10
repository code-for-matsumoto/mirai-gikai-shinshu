import { UserPlus } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { MIN_PASSWORD_LENGTH } from "#src/features/auth/shared/utils/auth-settings.ts";

/**
 * 管理者を追加するフォーム。仮のパスワードは追加する人が決めて、本人に別の手段で伝える
 * （このサイトはメールを送らない）。本人は、最初のログインのあとにパスワードを変える。
 */
export function CreateAdminForm() {
  return (
    <ActionForm
      action="/admin/users?create"
      label="管理者の追加"
      fields={["name", "email", "temporaryPassword"]}
      resetOnSuccess
      className="space-y-4 rounded border border-line p-4"
    >
      <TextField
        id="new-admin-name"
        name="name"
        label="表示名"
        defaultValue=""
        required
        maxLength={50}
        autoComplete="off"
        hint="管理画面と操作の記録に出ます。"
      />
      <TextField
        id="new-admin-email"
        name="email"
        label="メールアドレス"
        type="email"
        defaultValue=""
        required
        autoComplete="off"
        hint="ログインに使います。このアドレスにメールは送りません。"
      />
      <TextField
        id="new-admin-password"
        name="temporaryPassword"
        label="仮のパスワード"
        type="password"
        defaultValue=""
        required
        autoComplete="new-password"
        hint={`${MIN_PASSWORD_LENGTH}文字以上。メールやチャットに残さず、会ったときや電話などで本人に伝えてください。本人は、最初にログインしたあとに自分のパスワードに変えます。`}
      />
      <SubmitButton variant="primary">
        <UserPlus aria-hidden="true" className="size-4" />
        管理者を追加する
      </SubmitButton>
    </ActionForm>
  );
}
