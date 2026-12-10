import { type FormEvent, useState } from "react";
import { auth } from "void/client";

export default function AdminLoginPage() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // 入力欄は非制御にして、送信時の値を読む。
    // 画面の JavaScript が動き出す前に入力された値も拾える。
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setPending(true);
    setFailed(false);
    const { error } = await auth.signIn.email({ email, password });
    if (error) {
      setFailed(true);
      setPending(false);
      return;
    }
    // セッションの Cookie を持った状態で、管理画面を読み込み直す。
    window.location.assign("/admin");
  }

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-xl font-bold">管理者ログイン</h1>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1">
          <label className="block text-sm" htmlFor="email">
            メールアドレス
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            className="w-full rounded border border-line px-3 py-2"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm" htmlFor="password">
            パスワード
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="w-full rounded border border-line px-3 py-2"
          />
        </div>
        {failed && (
          <p className="text-sm text-danger" role="alert">
            ログインできませんでした。メールアドレスとパスワードを確かめてください。
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-primary px-4 py-2 text-primary-ink disabled:opacity-60"
        >
          ログイン
        </button>
      </form>
    </div>
  );
}
