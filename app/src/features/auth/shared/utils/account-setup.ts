/**
 * 管理画面を使う前に、本人がアカウントの画面（/admin/account）で済ませること。
 * 済ませるまで、アカウントの画面のほかの管理画面と管理者用の API は使えない
 * （requireAdmin が止める）。
 *
 * 1. 仮のパスワード（ほかの管理者が決めたもの）を、自分だけが知るパスワードに変える
 * 2. 2要素認証（認証アプリの TOTP）を有効にする。全員に求める（2026-12-11 に運営者が決めた）
 *
 * パスワードを先にするのは、2要素認証の設定を始めるときに、いまのパスワードを
 * 確かめるため。仮のパスワードはほかの管理者も知っているので、本人のものに
 * してから設定する。
 */
export type AccountSetupStep = "change_password" | "enable_two_factor";

type AccountSetupState = {
  mustChangePassword?: boolean | null;
  twoFactorEnabled?: boolean | null;
};

/** 次に済ませること。済ませることがなければ null。 */
export function findPendingAccountSetup(
  user: AccountSetupState
): AccountSetupStep | null {
  if (user.mustChangePassword === true) {
    return "change_password";
  }
  if (user.twoFactorEnabled !== true) {
    return "enable_two_factor";
  }
  return null;
}

/** アカウントの画面に移すときに付ける知らせ（admin-notice.ts の種類）。 */
export function accountSetupNotice(
  step: AccountSetupStep
): "must_change_password" | "must_enable_two_factor" {
  return step === "change_password"
    ? "must_change_password"
    : "must_enable_two_factor";
}

/** 管理者用の API が 403 を返すときの文。 */
export function accountSetupRefusal(step: AccountSetupStep): string {
  return step === "change_password"
    ? "パスワードを変えてから使ってください"
    : "2要素認証を有効にしてから使ってください";
}

/** アカウントの画面に出す、済ませることの一覧（順番どおり）。 */
export type AccountSetupChecklistItem = {
  step: AccountSetupStep;
  done: boolean;
};

/**
 * アカウントの画面の案内に出す一覧。済ませることがなければ空。
 * 仮のパスワードの人には、パスワードの変更と2要素認証の2つを、
 * そうでない人には、2要素認証の1つを出す。
 */
export function buildAccountSetupChecklist(
  user: AccountSetupState
): AccountSetupChecklistItem[] {
  if (findPendingAccountSetup(user) === null) {
    return [];
  }
  const items: AccountSetupChecklistItem[] = [];
  if (user.mustChangePassword === true) {
    items.push({ step: "change_password", done: false });
  }
  items.push({
    step: "enable_two_factor",
    done: user.twoFactorEnabled === true,
  });
  return items;
}
