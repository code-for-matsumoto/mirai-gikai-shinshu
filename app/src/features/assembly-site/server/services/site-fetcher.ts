import {
  FETCH_TIMEOUT_MS,
  isAssemblySiteUrl,
  USER_AGENT,
} from "../assembly-site-settings.ts";

/** 取得したページ。本文はバイト列のまま（文字コードは読む側で決める）。 */
export type FetchedPage = {
  status: number;
  contentType: string | null;
  body: Uint8Array<ArrayBuffer>;
};

/**
 * ページを取得する関数。テストでは、保存した HTML を返す関数に差し替える。
 * 通信に失敗したとき、県議会サイトの外の URL のときは、例外を投げる。
 */
export type PageFetcher = (url: string) => Promise<FetchedPage>;

/** 県議会サイトを取得する、本番用の関数を作る。 */
export function createSiteFetcher(
  fetchImpl: typeof fetch = fetch
): PageFetcher {
  return async (url) => {
    if (!isAssemblySiteUrl(url)) {
      throw new Error("県議会サイトの外の URL は取得しない");
    }
    const response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    // 転送で県のサイトの外に出たときは、中身を使わない。
    if (response.url !== "" && !isAssemblySiteUrl(response.url)) {
      throw new Error("県議会サイトの外に転送された");
    }
    return {
      status: response.status,
      contentType: response.headers.get("content-type"),
      body: new Uint8Array(await response.arrayBuffer()),
    };
  };
}
