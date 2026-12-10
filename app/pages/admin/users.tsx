import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { AdminUserList } from "#src/features/admin-users/client/components/admin-user-list.tsx";
import { CreateAdminForm } from "#src/features/admin-users/client/components/create-admin-form.tsx";
import type { Props } from "./users.server.ts";

export default function AdminUsersPage({
  shell,
  admins,
  currentAdminId,
  now,
}: Props) {
  const activeCount = admins.filter((admin) => !admin.suspended).length;
  return (
    <AdminShell
      shell={shell}
      title="管理者"
      description={
        <p>
          管理画面にログインできる人の一覧です。追加・停止・再開と、端末をなくした人の2要素認証を外す操作、パスワードを忘れた人の仮のパスワードの設定ができます。操作は「操作の記録」に残ります。
        </p>
      }
    >
      <section aria-labelledby="admins-heading" className="space-y-3">
        <h2 id="admins-heading" className="text-lg font-bold">
          管理者の一覧（有効 {activeCount}人・全{admins.length}人）
        </h2>
        <AdminUserList
          admins={admins}
          currentAdminId={currentAdminId}
          now={new Date(now)}
        />
      </section>

      <section aria-labelledby="create-heading" className="space-y-3">
        <h2 id="create-heading" className="text-lg font-bold">
          管理者を追加する
        </h2>
        <CreateAdminForm />
      </section>
    </AdminShell>
  );
}
