import { Link } from "@void/react";
import { KeyRound, Pause, Play, ShieldOff } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { MIN_PASSWORD_LENGTH } from "#src/features/auth/shared/utils/auth-settings.ts";

export type AdminUserItem = {
  id: string;
  name: string;
  email: string;
  suspended: boolean;
  twoFactorEnabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

const BADGE = "inline-flex items-center rounded border px-2 py-0.5 text-sm";

function Badges({ admin, isSelf }: { admin: AdminUserItem; isSelf: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {isSelf && (
        <span className={`${BADGE} border-primary font-bold text-primary`}>
          あなた
        </span>
      )}
      {admin.suspended ? (
        <span className={`${BADGE} border-danger font-bold text-danger`}>
          停止中
        </span>
      ) : (
        <span className={`${BADGE} border-line-strong`}>有効</span>
      )}
      {admin.twoFactorEnabled ? (
        <span className={`${BADGE} border-line-strong`}>2要素認証あり</span>
      ) : (
        <span
          className={`${BADGE} border-caution-line bg-caution-surface text-caution`}
        >
          2要素認証なし
        </span>
      )}
      {admin.mustChangePassword && (
        <span
          className={`${BADGE} border-caution-line bg-caution-surface text-caution`}
        >
          仮のパスワードのまま
        </span>
      )}
    </div>
  );
}

/** ほかの管理者に対する操作。自分の行には出さない（自分のことはアカウントの画面で行う）。 */
function AdminActions({ admin }: { admin: AdminUserItem }) {
  const who = `${admin.name}（${admin.email}）`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {admin.suspended ? (
          <ActionForm
            action="/admin/users?resume"
            label={`${admin.name}の再開`}
          >
            <input type="hidden" name="userId" value={admin.id} />
            <SubmitButton>
              <Play aria-hidden="true" className="size-4" />
              再開する<span className="sr-only">: {who}</span>
            </SubmitButton>
          </ActionForm>
        ) : (
          <ActionForm
            action="/admin/users?suspend"
            label={`${admin.name}の停止`}
            confirm={{
              title: `${admin.name}さんを停止しますか`,
              body: [
                `${who} を停止します。ログインできなくなり、いまログインしている画面もすぐに使えなくなります。`,
                "あとで「再開する」で戻せます。最後の1人の有効な管理者は停止できません。",
              ],
              confirmLabel: "停止する",
              tone: "danger",
            }}
          >
            <input type="hidden" name="userId" value={admin.id} />
            <SubmitButton variant="danger">
              <Pause aria-hidden="true" className="size-4" />
              停止する<span className="sr-only">: {who}</span>
            </SubmitButton>
          </ActionForm>
        )}
        {admin.twoFactorEnabled && (
          <ActionForm
            action="/admin/users?resetTwoFactor"
            label={`${admin.name}の2要素認証`}
            confirm={{
              title: `${admin.name}さんの2要素認証を外しますか`,
              body: [
                "認証アプリの端末をなくした人のために使います。外すと、パスワードだけでログインできるようになり、いまログインしている画面は使えなくなります。",
                "本人に確かめてから外してください（電話や会って確かめるなど）。外したら、本人に、ログインしたあとに2要素認証を設定し直すよう伝えてください。",
              ],
              confirmLabel: "2要素認証を外す",
              tone: "danger",
            }}
          >
            <input type="hidden" name="userId" value={admin.id} />
            <SubmitButton variant="danger">
              <ShieldOff aria-hidden="true" className="size-4" />
              2要素認証を外す<span className="sr-only">: {who}</span>
            </SubmitButton>
          </ActionForm>
        )}
      </div>
      <details className="rounded border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 px-3 text-sm text-primary">
          <KeyRound aria-hidden="true" className="size-4" />
          仮のパスワードを設定し直す<span className="sr-only">: {who}</span>
        </summary>
        <ActionForm
          action="/admin/users?resetPassword"
          label={`${admin.name}の仮のパスワード`}
          fields={["temporaryPassword"]}
          resetOnSuccess
          className="space-y-3 border-t border-line p-3"
          confirm={{
            title: `${admin.name}さんの仮のパスワードを設定しますか`,
            body: [
              "パスワードを忘れた人のために使います。いまのパスワードは使えなくなり、ログインしている画面も使えなくなります。",
              "仮のパスワードは、別の手段で本人に伝えてください。本人は、ログインしたあとにパスワードを変えます。",
            ],
            confirmLabel: "設定する",
            tone: "danger",
          }}
        >
          <input type="hidden" name="userId" value={admin.id} />
          <TextField
            id={`reset-password-${admin.id}`}
            name="temporaryPassword"
            label="仮のパスワード"
            type="password"
            defaultValue=""
            required
            autoComplete="new-password"
            hint={`${MIN_PASSWORD_LENGTH}文字以上。`}
          />
          <SubmitButton>設定する</SubmitButton>
        </ActionForm>
      </details>
    </div>
  );
}

/** 管理者の一覧。有効な人を先に並べる。 */
export function AdminUserList({
  admins,
  currentAdminId,
  now,
}: {
  admins: AdminUserItem[];
  currentAdminId: string;
  now: Date;
}) {
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {admins.map((admin) => {
        const isSelf = admin.id === currentAdminId;
        return (
          <li key={admin.id} className="space-y-3 p-3">
            <div className="space-y-1">
              <p className="font-bold">{admin.name}</p>
              <p className="text-sm break-all">{admin.email}</p>
              <p className="text-sm text-ink-muted">
                追加: {formatJapanDateTime(admin.createdAt, now)}
              </p>
            </div>
            <Badges admin={admin} isSelf={isSelf} />
            {isSelf ? (
              <p className="text-sm">
                自分のパスワードと2要素認証は、
                <Link href="/admin/account" className="text-primary underline">
                  アカウントの画面
                </Link>
                で変えます。自分自身は停止できません。
              </p>
            ) : (
              <AdminActions admin={admin} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
