/** プレビューのページのパスの頭。 */
export const PREVIEW_PATH_PREFIX = "/preview/";

/** プレビューのページ（`/preview/` の下）か。 */
export function isPreviewPath(path: string): boolean {
  return path === "/preview" || path.startsWith(PREVIEW_PATH_PREFIX);
}

/** 議案のプレビューのパス。 */
export function billPreviewPath(token: string): string {
  return `${PREVIEW_PATH_PREFIX}bills/${token}`;
}
