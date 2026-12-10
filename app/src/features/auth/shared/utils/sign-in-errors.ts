/**
 * ログインの画面に出す、失敗の知らせ。Better Auth の API が返したエラー
 * （HTTP の状態とエラーの種類）から作る。
 */

export type SignInError = { status?: number; code?: string };

export type SignInErrorMessage = {
  message: string;
  /** 最初の画面（メールアドレスとパスワード）からやり直すか。 */
  restart: boolean;
};

const RATE_LIMITED =
  "続けて失敗したため、しばらく受け付けません。数分おいてから、もう一度試してください。";

/** メールアドレスとパスワードを送ったときの失敗。 */
export function describePasswordStepError(error: SignInError): string {
  if (error.status === 429) {
    return RATE_LIMITED;
  }
  if (error.code === "BANNED_USER") {
    return "この管理者は停止されています。ほかの管理者に確かめてください。";
  }
  return "ログインできませんでした。メールアドレスとパスワードを確かめてください。";
}

/** 2要素認証のコード（またはバックアップコード）を送ったときの失敗。 */
export function describeCodeStepError(error: SignInError): SignInErrorMessage {
  switch (error.code) {
    case "INVALID_CODE":
      return {
        message:
          "コードが違います。認証アプリに出ている、いまのコードを入れてください。",
        restart: false,
      };
    case "INVALID_BACKUP_CODE":
      return {
        message: "バックアップコードが違うか、すでに使ったコードです。",
        restart: false,
      };
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return { message: RATE_LIMITED, restart: true };
    case "BANNED_USER":
      return {
        message:
          "この管理者は停止されています。ほかの管理者に確かめてください。",
        restart: true,
      };
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
    case "INVALID_TWO_FACTOR_COOKIE":
      return {
        message:
          "時間がたったか、続けて間違えたため、受け付けられませんでした。メールアドレスとパスワードから、やり直してください。",
        restart: true,
      };
  }
  if (error.status === 429) {
    return { message: RATE_LIMITED, restart: false };
  }
  return {
    message: "確かめられませんでした。もう一度試してください。",
    restart: false,
  };
}
