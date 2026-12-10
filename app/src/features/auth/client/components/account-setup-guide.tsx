import { Circle, CircleCheck } from "lucide-react";
import type {
  AccountSetupChecklistItem,
  AccountSetupStep,
} from "../../shared/utils/account-setup.ts";

const STEP_LABELS: Record<AccountSetupStep, string> = {
  change_password:
    "仮のパスワードを、自分だけが知るパスワードに変える（下の「パスワードの変更」）",
  enable_two_factor:
    "2要素認証を有効にする（下の「2要素認証」。スマホの認証アプリを使います）",
};

/**
 * アカウントの画面の上に出す案内。管理画面を使う前に済ませること
 * （仮のパスワードの変更・2要素認証。account-setup.ts）を、順番に並べる。
 */
export function AccountSetupGuide({
  items,
}: {
  items: AccountSetupChecklistItem[];
}) {
  return (
    <section
      aria-labelledby="account-setup-heading"
      className="space-y-2 rounded border border-caution-line bg-caution-surface p-4 text-sm"
    >
      <h2 id="account-setup-heading" className="font-bold">
        管理画面を使う前に、次のことを済ませてください
      </h2>
      <ol className="space-y-1">
        {items.map((item, index) => (
          <li key={item.step} className="flex gap-2">
            {item.done ? (
              <CircleCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-primary"
              />
            ) : (
              <Circle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            )}
            <span>
              {index + 1}. {STEP_LABELS[item.step]}
              <span className="font-bold">
                {item.done ? "（済み）" : "（まだ）"}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p>
        済ませるまで、管理画面のほかの画面は開けません。全員に2要素認証を求めています。
      </p>
    </section>
  );
}
