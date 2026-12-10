import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { AccountSetupGuide } from "#src/features/auth/client/components/account-setup-guide.tsx";
import { ChangePasswordForm } from "#src/features/auth/client/components/change-password-form.tsx";
import { TwoFactorPanel } from "#src/features/auth/client/components/two-factor-panel.tsx";
import type { Props } from "./account.server.ts";

export default function AdminAccountPage({
  shell,
  email,
  mustChangePassword,
  twoFactor,
  setupChecklist,
  reveal,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="アカウント"
      description={<p>ログインしている管理者: {email}</p>}
    >
      {setupChecklist.length > 0 && (
        <AccountSetupGuide items={setupChecklist} />
      )}

      <section aria-labelledby="password-heading" className="space-y-3">
        <h2 id="password-heading" className="text-lg font-bold">
          パスワードの変更
        </h2>
        {mustChangePassword && (
          <p className="rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
            ほかの管理者が設定した仮のパスワードでログインしています。自分だけが知るパスワードに変えてください。変えるまで、管理画面のほかの画面は開けません。
          </p>
        )}
        <ChangePasswordForm email={email} />
      </section>

      <section aria-labelledby="two-factor-heading" className="space-y-3">
        <h2 id="two-factor-heading" className="text-lg font-bold">
          2要素認証
        </h2>
        <TwoFactorPanel
          status={twoFactor}
          mustChangePasswordFirst={mustChangePassword}
          setupUri={reveal?.kind === "setup" ? reveal.totpUri : null}
          backupCodes={
            reveal?.kind === "backup_codes"
              ? { codes: reveal.backupCodes, justEnabled: reveal.justEnabled }
              : null
          }
        />
      </section>
    </AdminShell>
  );
}
