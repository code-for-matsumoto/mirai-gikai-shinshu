import { Link } from "@void/react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { groupSecret, readTotpSecret } from "../../shared/utils/totp-uri.ts";
import { TotpQrCode } from "./totp-qr-code.tsx";

type Status = { enabled: boolean; pendingSetup: boolean };

type Props = {
  status: Status;
  /** 仮のパスワードのままか。そのときは、パスワードを変えるまで設定を始めさせない。 */
  mustChangePasswordFirst: boolean;
  /** 設定を始めた応答でだけ届く、認証アプリに読み込ませる URI。 */
  setupUri: string | null;
  /** 有効にした・作り直した応答でだけ届く、バックアップコード。 */
  backupCodes: { codes: string[]; justEnabled: boolean } | null;
};

function PasswordField({ id }: { id: string }) {
  return (
    <TextField
      id={id}
      name="password"
      label="いまのパスワード"
      type="password"
      defaultValue=""
      required
      autoComplete="current-password"
    />
  );
}

function BackupCodes({
  codes,
  justEnabled,
}: {
  codes: string[];
  justEnabled: boolean;
}) {
  return (
    <section
      aria-labelledby="backup-codes-heading"
      className="space-y-3 rounded border border-primary p-4"
    >
      <h3 id="backup-codes-heading" className="font-bold">
        {justEnabled
          ? "2要素認証を有効にしました。バックアップコードを控えてください"
          : "新しいバックアップコード"}
      </h3>
      <p className="text-sm">
        認証アプリの端末をなくしたときに、コードの代わりに使います。1つのコードは1回だけ使えます。
        <strong>この画面を離れると、もう表示されません。</strong>
        紙に書き留めるか、パスワードの管理ツールに保存してください。
        {!justEnabled && "前のバックアップコードは、もう使えません。"}
      </p>
      {justEnabled && (
        <p className="text-sm">
          控えたら、管理画面のほかの画面も使えます。
          <Link href="/admin" className="text-primary underline">
            管理画面のトップへ
          </Link>
        </p>
      )}
      <ul
        aria-label="バックアップコード"
        className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5"
      >
        {codes.map((code) => (
          <li
            key={code}
            className="rounded border border-line bg-surface-muted px-2 py-1 text-center"
          >
            {code}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SetupSteps({ setupUri }: { setupUri: string | null }) {
  const secret = setupUri ? readTotpSecret(setupUri) : null;
  return (
    <div className="space-y-4 rounded border border-line p-4">
      {setupUri ? (
        <ol className="list-decimal space-y-4 pl-5 text-sm">
          <li className="space-y-2">
            <p>
              スマホの認証アプリ（Google Authenticator・Microsoft
              Authenticator・1Password など）で、この QR コードを読み取ります。
            </p>
            <TotpQrCode uri={setupUri} />
            {secret && (
              <p>
                読み取れないときは、アプリに次の鍵を手で入れます（時間ベース・6桁）:{" "}
                <code data-testid="totp-secret" className="font-mono break-all">
                  {groupSecret(secret)}
                </code>
              </p>
            )}
          </li>
          <li>アプリに出た6桁のコードを、下に入れて確かめます。</li>
        </ol>
      ) : (
        <p className="text-sm">
          2要素認証の設定の途中です。認証アプリに登録したコードを入れてください。QR
          コードを読み取る前に画面を離れたときは、「取りやめる」を押して、最初からやり直してください。
        </p>
      )}
      <ActionForm
        action="/admin/account?confirmTwoFactor"
        label="2要素認証の確かめ"
        fields={["code"]}
        className="space-y-3"
      >
        <TextField
          id="totp-code"
          name="code"
          label="認証アプリのコード（6桁）"
          defaultValue=""
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={9}
        />
        <SubmitButton variant="primary">確かめて有効にする</SubmitButton>
      </ActionForm>
      <ActionForm
        action="/admin/account?cancelTwoFactor"
        label="設定の取りやめ"
      >
        <SubmitButton>取りやめる</SubmitButton>
      </ActionForm>
    </div>
  );
}

/**
 * 自分の2要素認証（認証アプリの TOTP）。有効にする・外す・バックアップコードを作り直す。
 * QR コードとバックアップコードは、その操作の応答でだけ届く。コードを入れまちがえて
 * 画面が更新されても消えないように、届いた値をこの画面の中で持っておく。
 */
export function TwoFactorPanel({
  status,
  mustChangePasswordFirst,
  setupUri,
  backupCodes,
}: Props) {
  const [heldSetupUri, setHeldSetupUri] = useState(setupUri);
  useEffect(() => {
    if (setupUri) {
      setHeldSetupUri(setupUri);
    }
  }, [setupUri]);

  if (status.enabled) {
    return (
      <div className="space-y-4">
        {backupCodes && (
          <BackupCodes
            codes={backupCodes.codes}
            justEnabled={backupCodes.justEnabled}
          />
        )}
        <p className="flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="size-5 text-primary" />
          2要素認証は有効です。ログインのときに、認証アプリのコードを求めます。
        </p>
        <details className="rounded border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-primary">
            バックアップコードを作り直す
          </summary>
          <ActionForm
            action="/admin/account?regenerateBackupCodes"
            label="バックアップコードの作り直し"
            fields={["password"]}
            resetOnSuccess
            className="space-y-3 border-t border-line p-3"
          >
            <p className="text-sm">
              コードを使い切りそうなとき、控えをなくしたときに作り直します。前のコードは使えなくなります。
            </p>
            <PasswordField id="regenerate-password" />
            <SubmitButton>作り直す</SubmitButton>
          </ActionForm>
        </details>
        <details className="rounded border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-primary">
            端末を替える（設定し直す）
          </summary>
          <ActionForm
            action="/admin/account?disableTwoFactor"
            label="2要素認証の設定し直し"
            fields={["password"]}
            className="space-y-3 border-t border-line p-3"
            confirm={{
              title: "2要素認証を設定し直しますか",
              body: [
                "いまの認証アプリの登録とバックアップコードは、使えなくなります。",
                "続けて、新しい端末で設定してください。設定し直すまで、管理画面のほかの画面は開けません。",
              ],
              confirmLabel: "設定し直す",
              tone: "danger",
            }}
          >
            <p className="text-sm">
              スマホを替えるときなどに使います。いまの登録を消してから、新しい端末で設定し直します。端末をなくしてログインできないときは、ほかの管理者に「2要素認証を外す」を頼んでください。
            </p>
            <PasswordField id="disable-password" />
            <SubmitButton variant="danger">
              <RefreshCw aria-hidden="true" className="size-4" />
              いまの登録を消して、設定し直す
            </SubmitButton>
          </ActionForm>
        </details>
      </div>
    );
  }

  if (status.pendingSetup) {
    return <SetupSteps setupUri={heldSetupUri} />;
  }

  const intro = (
    <p>
      2要素認証は有効になっていません。管理者の全員に、有効にすることを求めています。有効にすると、ログインのときに、パスワードに加えてスマホの認証アプリ（Google
      Authenticator・Microsoft Authenticator・1Password
      など）のコードを求めます。パスワードが知られても、ほかの人は入れません。
    </p>
  );

  if (mustChangePasswordFirst) {
    return (
      <div className="space-y-3">
        {intro}
        <p className="text-sm">
          先に、上の「パスワードの変更」でパスワードを変えてください。変えると、ここで設定を始められます。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {intro}
      <ActionForm
        action="/admin/account?startTwoFactor"
        label="2要素認証の設定"
        fields={["password"]}
        resetOnSuccess
        className="space-y-3 rounded border border-line p-4"
      >
        <PasswordField id="start-two-factor-password" />
        <SubmitButton variant="primary">
          <ShieldCheck aria-hidden="true" className="size-4" />
          2要素認証の設定を始める
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
