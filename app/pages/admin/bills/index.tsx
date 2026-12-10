import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { BillFilterForm } from "#src/features/bills/client/components/bill-filter-form.tsx";
import { BillPublishList } from "#src/features/bills/client/components/bill-publish-list.tsx";
import type { Props } from "./index.server.ts";

export default function AdminBillsPage({
  shell,
  filter,
  sessions,
  selectedSession,
  items,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title={selectedSession ? `議案（${selectedSession.name}）` : "議案"}
      description={
        <p>
          取り込んだ議案は下書きで入ります。内容を確かめて公開してください。件名を押すと、編集の画面に移ります。
        </p>
      }
    >
      <BillFilterForm sessions={sessions} filter={filter} />
      <BillPublishList items={items} selectedSession={selectedSession} />
    </AdminShell>
  );
}
