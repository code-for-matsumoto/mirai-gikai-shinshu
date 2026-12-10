/**
 * 2要素認証の秘密とバックアップコードを、その操作の応答の1回だけ画面に出すための置き場。
 *
 * action が値を置き、同じリクエストの中で続けて動く loader が取り出す
 * （Void は、action が何も返さないと、同じリクエストのまま loader を動かして
 * ページを描く）。リクエストの間しか持たないので、DB・Cookie・URL・ログには残らない。
 * ページを読み直すと、もう出ない。
 */

export type TwoFactorReveal =
  | {
      kind: "setup";
      /** 認証アプリに読み込ませる otpauth:// の URI（QR コードにする）。 */
      totpUri: string;
    }
  | {
      kind: "backup_codes";
      backupCodes: string[];
      /** 2要素認証を有効にした直後か（作り直したときは false）。 */
      justEnabled: boolean;
    };

const reveals = new WeakMap<Request, TwoFactorReveal>();

export function revealForThisResponse(
  request: Request,
  reveal: TwoFactorReveal
): void {
  reveals.set(request, reveal);
}

export function takeReveal(request: Request): TwoFactorReveal | null {
  const reveal = reveals.get(request) ?? null;
  reveals.delete(request);
  return reveal;
}
