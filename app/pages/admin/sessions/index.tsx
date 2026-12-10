import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { SessionOverviewList } from "#src/features/assembly-sessions/client/components/session-overview-list.tsx";
import type { Props } from "./index.server.ts";

export default function AdminSessionsPage({ shell, sessions }: Props) {
  return (
    <AdminShell
      shell={shell}
      title="会期"
      description={
        <p>
          会期は、取り込みで県議会サイトから作ります。会期の名前を押すと、名前に関わる値と日程を直せます。
        </p>
      }
    >
      <SessionOverviewList sessions={sessions} />
    </AdminShell>
  );
}
