import { AdminLoginForm } from "#src/features/auth/client/components/admin-login-form.tsx";

export default function AdminLoginPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-xl font-bold">管理者ログイン</h1>
      <AdminLoginForm />
    </div>
  );
}
