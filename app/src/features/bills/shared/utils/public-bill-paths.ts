import type { RouteUrl } from "void/routes";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type { BillNumberSeries } from "../types/bill-values.ts";

/** 公開ページの URL を決めるのに使う、議案と会期の値。 */
export type BillPathSource = {
  bill: { id: number; numberSeries: BillNumberSeries; number: number };
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
};

/**
 * 議案を公開・更新・非公開にしたときに、キャッシュを消す公開ページのパス。
 * 議案の詳細・会期のページの URL は、公開ページを作る Issue（#19）で決まる。
 * 決まったら、ここに足す（引数には、会期と議案を識別できる値をすべて渡してある）。
 * いまは、議案の一覧が載るトップページだけを返す。
 */
export function getPublicPathsForBill(_source: BillPathSource): RouteUrl[] {
  return ["/"];
}

/** 複数の議案のパスを、重ならないようにまとめる。 */
export function getPublicPathsForBills(sources: BillPathSource[]): RouteUrl[] {
  return [...new Set(sources.flatMap(getPublicPathsForBill))];
}

/**
 * 会期そのもの（名称・開会日・閉会日）を変えたときに、キャッシュを消すパス。
 * 会期のページの URL も #19 で決まる。いまはトップページだけ。
 */
export function getPublicPathsForSession(
  _session: BillPathSource["session"]
): RouteUrl[] {
  return ["/"];
}
