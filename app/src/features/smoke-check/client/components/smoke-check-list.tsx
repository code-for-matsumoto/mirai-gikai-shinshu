import type { SmokeCheck } from "../../server/repositories/smoke-check-repository.ts";
import { formatCheckedAt } from "../../shared/utils/format-checked-at.ts";

const SOURCE_LABELS: Record<SmokeCheck["source"], string> = {
  admin: "管理画面",
  workflow: "Workflow",
  seed: "初期データ",
};

export function SmokeCheckList({ smokeChecks }: { smokeChecks: SmokeCheck[] }) {
  if (smokeChecks.length === 0) {
    return <p className="text-ink-muted">記録はまだありません。</p>;
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {smokeChecks.map((check) => (
        <li key={check.id} className="flex gap-3 py-2 text-sm">
          <span className="w-24 shrink-0 text-ink-muted">
            {SOURCE_LABELS[check.source]}
          </span>
          <span className="flex-1">{check.note}</span>
          <time className="shrink-0 text-ink-muted" dateTime={check.createdAt}>
            {formatCheckedAt(check.createdAt)}
          </time>
        </li>
      ))}
    </ul>
  );
}
