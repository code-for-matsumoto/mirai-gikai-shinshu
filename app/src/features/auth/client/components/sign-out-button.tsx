import { auth } from "void/client";
import { ADMIN_LOGIN_PATH } from "../../shared/utils/admin-path.ts";

export function SignOutButton() {
  async function handleSignOut() {
    await auth.signOut();
    window.location.assign(ADMIN_LOGIN_PATH);
  }

  return (
    <button
      type="button"
      className="rounded border border-line px-3 py-1"
      onClick={handleSignOut}
    >
      ログアウト
    </button>
  );
}
