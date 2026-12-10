export const ADMIN_LOGIN_PATH = "/admin/login";

/** 自分のアカウント（パスワードの変更・2要素認証）の画面。 */
export const ADMIN_ACCOUNT_PATH = "/admin/account";

const ADMIN_PAGE_PREFIX = "/admin";
const ADMIN_API_PREFIX = "/api/admin";

/** 管理者だけに見せるパスの種類。誰でも見られるパスは null。 */
export type AdminPathKind = "page" | "api" | null;

/**
 * 管理者だけに見せるパスかどうかを判定する。
 * `/admin` の下は画面（"page"）、`/api/admin` の下は API（"api"）。
 * ログイン画面だけは除く。
 * 判定は大文字・小文字を区別しない（ルーターの側が区別しない設定に
 * 変わっても、守りが外れないようにするため）。
 */
export function getAdminPathKind(pathname: string): AdminPathKind {
  const normalized = normalizePath(pathname);
  if (normalized === ADMIN_LOGIN_PATH) {
    return null;
  }
  if (isUnder(normalized, ADMIN_API_PREFIX)) {
    return "api";
  }
  if (isUnder(normalized, ADMIN_PAGE_PREFIX)) {
    return "page";
  }
  return null;
}

/**
 * アカウントの画面で済ませることが残っている管理者（仮のパスワードのまま・
 * 2要素認証を有効にしていない。account-setup.ts）が開いてよい画面か
 * （アカウントの画面だけ）。ほかの管理画面は、済ませるまでアカウントの画面に移す。
 */
export function isAllowedDuringAccountSetup(pathname: string): boolean {
  return normalizePath(pathname) === ADMIN_ACCOUNT_PATH;
}

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** 連続するスラッシュと末尾のスラッシュを取り除き、小文字にする。 */
function normalizePath(pathname: string): string {
  const collapsed = pathname.toLowerCase().replace(/\/{2,}/g, "/");
  if (collapsed.length > 1 && collapsed.endsWith("/")) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}
