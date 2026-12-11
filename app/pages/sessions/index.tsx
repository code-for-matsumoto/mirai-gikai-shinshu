import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { SessionList } from "#src/features/bills/client/components/session-list.tsx";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type { Props } from "./index.server.ts";

export default function SessionsPage({ sessions }: Props) {
  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[{ label: "トップ", href: "/" }, { label: "定例会・臨時会" }]}
      />
      <div className="space-y-3">
        <h1 className="text-2xl font-bold sm:text-title">
          定例会・臨時会の一覧
        </h1>
        <p className="leading-relaxed">
          長野県議会は、年4回の
          <GlossaryTerm term="定例会" />
          と、必要なときに開く
          <GlossaryTerm term="臨時会" />
          で議案を審議します。会期を選ぶと、提出された議案と議決の結果を見られます。
        </p>
      </div>
      {sessions.length === 0 ? (
        <p>まだ会期の情報がありません。</p>
      ) : (
        <SessionList sessions={sessions} />
      )}
    </div>
  );
}
