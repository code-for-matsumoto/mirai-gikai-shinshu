import { Link } from "@void/react";
import { CircleAlert } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { Props } from "./index.server.ts";

export default function AdminQuestionNoticesPage({
  shell,
  sessions,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title="発言通告"
      description={
        <p>
          県議会サイトの発言通告（本会議で、だれが・いつ・何を質問するか）から作った、会期ごとの版です。取り込み（「会期と議案」と同じ実行）が、内容が変わるたびに下書きを作ります。名簿の氏名と一致しない発言者は「確認待ち」になります。議員を選ぶか「結びつけない」を選び、県議会のページと見比べてから公開してください。
        </p>
      }
    >
      {sessions.length === 0 ? (
        <p className="rounded bg-surface-muted p-4">
          まだ発言通告の下書きも、公開している版もありません。会期のページに発言通告が載ると、
          <Link
            href="/admin/imports"
            className="text-primary underline underline-offset-4"
          >
            取り込み
          </Link>
          で下書きができます。
        </p>
      ) : (
        <ul className="divide-y divide-line rounded border border-line">
          {sessions.map((session) => (
            <li key={session.id} className="space-y-1 p-3">
              <Link
                href={`/admin/question-notices/${session.id}`}
                className="font-bold text-primary underline underline-offset-4"
              >
                {session.name}
              </Link>
              <ul className="space-y-1 text-sm">
                {session.draft && (
                  <li className="flex flex-wrap items-center gap-x-2">
                    <span className="font-bold">判断待ちの下書き</span>
                    <span>
                      発言者{session.draft.notices}人・
                      {formatJapanDateTime(session.draft.createdAt, nowDate)}
                      に作成
                    </span>
                    {session.draft.pending > 0 && (
                      <span className="inline-flex items-center gap-1 text-caution">
                        <CircleAlert aria-hidden="true" className="size-4" />
                        確認待ちの発言者 {session.draft.pending}人
                      </span>
                    )}
                  </li>
                )}
                {session.published && (
                  <li>
                    公開中: 発言者{session.published.notices}人
                    {session.published.publishedAt &&
                      `・${formatJapanDateTime(session.published.publishedAt, nowDate)}に公開`}
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
