import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  describeCodeStepError,
  describePasswordStepError,
} from "../../shared/utils/sign-in-errors.ts";
import { adminAuthClient } from "../admin-auth-client.ts";

const INPUT_CLASS = "w-full rounded border border-line-strong px-3 py-2";
const SUBMIT_CLASS =
  "w-full rounded bg-brand-gradient px-4 py-2 text-primary-ink disabled:opacity-60";

/**
 * 管理者のログイン。メールアドレスとパスワードを確かめ、2要素認証を有効にしている
 * 管理者には、続けて認証アプリのコード（またはバックアップコード）を求める。
 */
export function AdminLoginForm() {
  const [step, setStep] = useState<"password" | "code">("password");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);
  // 画面の JavaScript が動き出すまで、送信できないようにする。
  // その前に送信すると、ブラウザがフォームをそのまま送ってしまう。
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);

  // コードを求める画面に変わったら、コードの欄にフォーカスを移す。
  useEffect(() => {
    if (step === "code") {
      codeInputRef.current?.focus();
    }
  }, [step]);

  function finish() {
    // セッションの Cookie を持った状態で、管理画面を読み込み直す。
    window.location.assign("/admin");
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // 入力欄は非制御にして、送信時の値を読む。
    // 画面の JavaScript が動き出す前に入力された値も拾える。
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(null);
    const { data, error: signInError } = await adminAuthClient.signIn.email({
      email,
      password,
    });
    if (signInError) {
      setError(describePasswordStepError(signInError));
      setPending(false);
      return;
    }
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      setStep("code");
      setPending(false);
      return;
    }
    finish();
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    setPending(true);
    setError(null);
    const { error: verifyError } = useBackupCode
      ? await adminAuthClient.twoFactor.verifyBackupCode({ code })
      : await adminAuthClient.twoFactor.verifyTotp({ code });
    if (verifyError) {
      const described = describeCodeStepError(verifyError);
      setError(described.message);
      setPending(false);
      if (described.restart) {
        setStep("password");
        setUseBackupCode(false);
      }
      return;
    }
    finish();
  }

  /*
   * 読み上げで伝わるように、知らせる場所（role="alert"）は最初から置いておき、
   * 中身だけを入れ替える。あとから要素ごと足すと、読み上げないことがある。
   */
  const alert = (
    <p className="text-sm text-danger empty:hidden" role="alert">
      {error}
    </p>
  );

  if (step === "code") {
    return (
      <form className="space-y-4" method="post" onSubmit={handleCodeSubmit}>
        <p className="text-sm">
          {useBackupCode
            ? "控えておいたバックアップコード（「xxxxx-xxxxx」の形）を入れてください。1つのコードは1回だけ使えます。"
            : "2要素認証を有効にしています。スマホの認証アプリに出ている6桁のコードを入れてください。"}
        </p>
        <div className="space-y-1">
          <label className="block text-sm" htmlFor="code">
            {useBackupCode ? "バックアップコード" : "認証アプリのコード（6桁）"}
          </label>
          <input
            ref={codeInputRef}
            id="code"
            name="code"
            // 切り替えたら、入れかけた値を消す。
            key={useBackupCode ? "backup" : "totp"}
            type="text"
            inputMode={useBackupCode ? "text" : "numeric"}
            autoComplete="one-time-code"
            required
            className={INPUT_CLASS}
          />
        </div>
        {alert}
        <button
          type="submit"
          disabled={!ready || pending}
          className={SUBMIT_CLASS}
        >
          確かめる
        </button>
        <button
          type="button"
          className="min-h-11 text-sm text-primary underline"
          onClick={() => {
            setUseBackupCode(!useBackupCode);
            setError(null);
            // 欄が入れ替わったあとに、フォーカスを移す。
            requestAnimationFrame(() => codeInputRef.current?.focus());
          }}
        >
          {useBackupCode
            ? "認証アプリのコードを使う"
            : "認証アプリを使えないとき（バックアップコードを使う）"}
        </button>
      </form>
    );
  }

  return (
    // method は、JavaScript が動かないまま送信されたときの備え。
    // 既定の GET だと、パスワードが URL に入る。
    <form className="space-y-4" method="post" onSubmit={handlePasswordSubmit}>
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
          className={INPUT_CLASS}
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
          className={INPUT_CLASS}
        />
      </div>
      {alert}
      <button
        type="submit"
        disabled={!ready || pending}
        className={SUBMIT_CLASS}
      >
        ログイン
      </button>
    </form>
  );
}
