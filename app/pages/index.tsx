import { SmokeCheckList } from "#src/features/smoke-check/client/components/smoke-check-list.tsx";
import { formatCheckedAt } from "#src/features/smoke-check/shared/utils/format-checked-at.ts";
import { SITE_DESCRIPTION, SITE_NAME } from "#src/lib/site.ts";
import type { Props } from "./index.server.ts";

export default function HomePage({ smokeChecks, renderedAt }: Props) {
  return (
    <div className="space-y-8">
      <section className="space-y-3 rounded-xl bg-brand-gradient px-6 py-8 text-primary-ink">
        <h1 className="text-2xl font-bold">{SITE_NAME}</h1>
        <p>{SITE_DESCRIPTION}現在準備中です。</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">疎通確認の記録</h2>
        <p className="text-sm text-ink-muted">
          このページを描画した時刻: {formatCheckedAt(renderedAt)}（{renderedAt}
          ）
        </p>
        <SmokeCheckList smokeChecks={smokeChecks} />
      </section>
    </div>
  );
}
