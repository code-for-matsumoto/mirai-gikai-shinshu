import { admin } from "better-auth/plugins";
import { defineAuth } from "void/auth";

// ログインできるのは管理者だけ。利用者による登録は受け付けない。
// 管理者の追加は、admin プラグインの createUser で行う。
export default defineAuth(({ defaults }) => ({
  ...defaults,
  emailAndPassword: {
    ...defaults.emailAndPassword,
    enabled: true,
    disableSignUp: true,
  },
  plugins: [admin()],
}));
