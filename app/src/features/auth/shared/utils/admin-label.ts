/** 操作の記録や確認の画面で、管理者を見分けるための文（「山田 太郎（yamada@example.com）」）。 */
export function formatAdminLabel(admin: {
  name: string;
  email: string;
}): string {
  return `${admin.name}（${admin.email}）`;
}
