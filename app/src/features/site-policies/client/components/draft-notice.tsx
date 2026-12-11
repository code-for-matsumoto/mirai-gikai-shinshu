import type { ReactNode } from "react";

/** 規約・方針のページの先頭に出す「このページは案です」の表示。 */
export function DraftNotice() {
  return (
    <div
      role="note"
      aria-label="このページは案です"
      className="space-y-1 rounded-2xl border-2 border-caution-line bg-caution-surface p-4 text-caution"
    >
      <p className="font-bold">
        このページは案です。運営者が内容を確認しています。
      </p>
      <p className="text-sm">
        確認が終わるまでに、内容が変わることがあります。「確認中」の印がある箇所は、まだ決まっていない内容です。
      </p>
    </div>
  );
}

/** 決まっていない内容（tentative）に付ける印。 */
export function TentativeMark({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-1 border-l-4 border-caution-line pl-3">
      <p className="text-xs font-bold text-caution">確認中</p>
      {children}
    </div>
  );
}
