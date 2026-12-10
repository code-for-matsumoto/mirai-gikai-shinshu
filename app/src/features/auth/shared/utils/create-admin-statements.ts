export type CreateAdminInput = {
  userId: string;
  accountId: string;
  name: string;
  email: string;
  /** better-auth/crypto の hashPassword で作ったハッシュ。平文を渡さない。 */
  passwordHash: string;
  /** 作成日時（ミリ秒）。 */
  now: number;
};

function quote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * 管理者を1人作る SQL を返す。
 * まだ管理者がいない DB には、画面からも API からも管理者を作れないので、
 * 最初の1人は SQL で入れる（scripts/create-admin.ts）。
 * Better Auth がメールとパスワードでのログインに使う行（user と account）を作る。
 */
export function buildCreateAdminStatements(input: CreateAdminInput): string[] {
  const now = String(Math.trunc(input.now));
  // Better Auth は、ログインのときにメールアドレスを小文字にして探す。
  const email = input.email.toLowerCase();

  return [
    "INSERT INTO `user` (`id`, `name`, `email`, `emailVerified`, `role`, `createdAt`, `updatedAt`) " +
      `VALUES (${quote(input.userId)}, ${quote(input.name)}, ${quote(email)}, 1, 'admin', ${now}, ${now})`,
    "INSERT INTO `account` (`id`, `accountId`, `providerId`, `userId`, `password`, `createdAt`, `updatedAt`) " +
      `VALUES (${quote(input.accountId)}, ${quote(input.userId)}, 'credential', ${quote(input.userId)}, ${quote(input.passwordHash)}, ${now}, ${now})`,
  ];
}
