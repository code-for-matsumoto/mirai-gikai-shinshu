import { formatCheckedAt } from "../src/features/smoke-check/shared/utils/format-checked-at";
import { SITE_NAME } from "../src/lib/site";
import type { Props } from "./index.server";

const SOURCE_LABELS = {
  admin: "管理画面",
  workflow: "Workflow",
  seed: "初期データ",
} as const;

export default function HomePage({ smokeChecks, renderedAt }: Props) {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-bold">{SITE_NAME}</h1>
        <p>
          長野県議会の議案や審議の内容を、暮らしの視点でわかりやすく伝えるサイトです。現在準備中です。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">疎通確認の記録</h2>
        <p className="text-sm text-ink-muted">
          このページを描画した時刻: {formatCheckedAt(renderedAt)}（{renderedAt}
          ）
        </p>
        {smokeChecks.length === 0 ? (
          <p className="text-ink-muted">記録はまだありません。</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {smokeChecks.map((check) => (
              <li key={check.id} className="flex gap-3 py-2 text-sm">
                <span className="w-24 shrink-0 text-ink-muted">
                  {SOURCE_LABELS[check.source]}
                </span>
                <span className="flex-1">{check.note}</span>
                <time className="shrink-0 text-ink-muted">
                  {formatCheckedAt(check.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
