/** 管理者で、停止されていないか。 */
export function isActiveAdmin(user: {
  role?: string | null;
  banned?: boolean | null;
}): boolean {
  return user.role === "admin" && user.banned !== true;
}
