import { ExternalLink } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { ISSUES_URL } from "#src/lib/site.ts";
import type { RosterSourceView } from "../../server/services/public-roster-pages.ts";

type SourceKind = "faction" | "district" | "committee";

const SOURCE_LABELS: Record<SourceKind, string> = {
  faction: "党派別議員名簿",
  district: "選挙区別議員名簿",
  committee: "委員会別議員名簿",
};

function sourceUrl(sources: RosterSourceView, kind: SourceKind): string {
  switch (kind) {
    case "faction":
      return sources.factionSourceUrl;
    case "district":
      return sources.districtSourceUrl;
    case "committee":
      return sources.committeeSourceUrl;
  }
}

function sourceDate(sources: RosterSourceView, kind: SourceKind): string {
  switch (kind) {
    case "faction":
      return `${formatJapaneseDate(sources.factionAsOf)}現在`;
    case "district":
      return sources.districtUpdatedOn
        ? `ページの更新日 ${formatJapaneseDate(sources.districtUpdatedOn)}`
        : "ページの更新日の記載なし";
    case "committee":
      return sources.committeeUpdatedOn
        ? `ページの更新日 ${formatJapaneseDate(sources.committeeUpdatedOn)}`
        : "ページの更新日の記載なし";
  }
}

/**
 * 名簿のページの「出典」。どの名簿の、いつ時点の情報かと、最終確認日を出す。
 * kinds には、そのページが使った名簿を渡す。
 */
export function RosterSourceNote({
  sources,
  kinds,
  extraLink,
}: {
  sources: RosterSourceView;
  kinds: SourceKind[];
  /** 名簿のほかに示す出典（議員の紹介のページなど）。 */
  extraLink?: { href: string; label: string };
}) {
  return (
    <section aria-labelledby="roster-source" className="space-y-3">
      <h2 id="roster-source" className="text-xl font-bold">
        出典
      </h2>
      <p className="leading-relaxed">
        長野県議会のサイトの名簿に載っている、氏名・ふりがな・選挙区・会派・委員会の所属と役職だけをまとめています。顔写真や連絡先は載せていません。
      </p>
      <ul className="space-y-2">
        {kinds.map((kind) => (
          <li key={kind}>
            <a
              href={sourceUrl(sources, kind)}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトの{SOURCE_LABELS[kind]}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            <span className="ml-2 text-sm text-ink-muted">
              （{sourceDate(sources, kind)}）
            </span>
          </li>
        ))}
        {extraLink && (
          <li>
            <a
              href={extraLink.href}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              {extraLink.label}
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </li>
        )}
      </ul>
      {sources.lastConfirmedOn && (
        <p className="text-sm text-ink-muted">
          最終確認日: {formatJapaneseDate(sources.lastConfirmedOn)}
          （県議会のサイトの名簿が、このページの内容と同じだと確かめた日）
        </p>
      )}
      <p className="text-sm text-ink-muted">
        内容に誤りを見つけたら、
        <a
          href={ISSUES_URL}
          className="text-primary underline underline-offset-4"
        >
          GitHub の Issue
        </a>
        でお知らせください。
      </p>
    </section>
  );
}
