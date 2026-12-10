import { type FormEvent, useEffect, useState } from "react";
import { auth } from "void/client";

export function AdminLoginForm() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  // 画面の JavaScript が動き出すまで、送信できないようにする。
  // その前に送信すると、ブラウザがフォームをそのまま送ってしまう。
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);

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
    // method は、JavaScript が動かないまま送信されたときの備え。
    // 既定の GET だと、パスワードが URL に入る。
    <form className="space-y-4" method="post" onSubmit={handleSubmit}>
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
          className="w-full rounded border border-line-strong px-3 py-2"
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
          className="w-full rounded border border-line-strong px-3 py-2"
        />
      </div>
      {/*
       * 読み上げで伝わるように、知らせる場所（role="alert"）は最初から置いておき、
       * 中身だけを入れ替える。あとから要素ごと足すと、読み上げないことがある。
       */}
      <p className="text-sm text-danger empty:hidden" role="alert">
        {failed &&
          "ログインできませんでした。メールアドレスとパスワードを確かめてください。"}
      </p>
      <button
        type="submit"
        disabled={!ready || pending}
        className="w-full rounded bg-brand-gradient px-4 py-2 text-primary-ink disabled:opacity-60"
      >
        ログイン
      </button>
    </form>
  );
}
