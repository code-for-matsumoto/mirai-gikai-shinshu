import { Link } from "@void/react";
import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { SignOutButton } from "#src/features/auth/client/components/sign-out-button.tsx";
import type { AdminShellData } from "../../server/load-admin-shell.ts";

type NavItem = {
  href:
    | "/admin"
    | "/admin/changes"
    | "/admin/bills"
    | "/admin/petitions"
    | "/admin/question-notices"
    | "/admin/sessions"
    | "/admin/budgets"
    | "/admin/themes"
    | "/admin/roster"
    | "/admin/imports"
    | "/admin/error-reports"
    | "/admin/ai-drafts"
    | "/admin/chats"
    | "/admin/interviews"
    | "/admin/users"
    | "/admin/audit-logs";
  label: string;
  exact?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "トップ", exact: true },
  { href: "/admin/changes", label: "変更の候補" },
  { href: "/admin/bills", label: "議案" },
  { href: "/admin/petitions", label: "請願・陳情" },
  { href: "/admin/question-notices", label: "発言通告" },
  { href: "/admin/sessions", label: "会期" },
  { href: "/admin/budgets", label: "当初予算" },
  { href: "/admin/themes", label: "テーマ・注目" },
  { href: "/admin/roster", label: "名簿" },
  { href: "/admin/imports", label: "取り込み" },
  { href: "/admin/error-reports", label: "誤りの報告" },
  { href: "/admin/ai-drafts", label: "AI の下書き" },
  { href: "/admin/chats", label: "AI チャット" },
  { href: "/admin/interviews", label: "AI インタビュー" },
  { href: "/admin/users", label: "管理者" },
  { href: "/admin/audit-logs", label: "操作の記録" },
];

/**
 * 管理画面の枠。案内（判断待ちの候補・未対応の誤りの報告の数つき）、操作のあとの知らせ、見出しを出す。
 * 知らせの場所（role="status"）は、中身がなくても置いておく（読み上げで伝わるように）。
 */
export function AdminShell({
  shell,
  title,
  description,
  actions,
  children,
}: {
  shell: AdminShellData;
  title: string;
  description?: ReactNode;
  /** 見出しの横に置く操作（リンクなど）。 */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { notice } = shell;
  return (
    <div className="space-y-6">
      <div className="space-y-3 border-b border-line pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-ink-muted">管理画面</span>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/account"
              className="inline-flex min-h-11 items-center text-primary underline"
            >
              {shell.adminName}
              <span className="sr-only">（アカウント）</span>
            </Link>
            <SignOutButton />
          </div>
        </div>
        <nav aria-label="管理画面の案内">
          <ul className="flex flex-wrap gap-x-1 gap-y-1 text-sm">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  activeMatch={item.exact ? "exact" : "prefix"}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded px-3 py-2 text-primary hover:bg-surface-muted data-[void-active]:bg-surface-muted data-[void-active]:font-bold"
                >
                  {item.label}
                  {item.href === "/admin/changes" &&
                    shell.pendingCandidates > 0 && (
                      <span className="rounded-full bg-danger px-2 text-xs font-bold text-primary-ink">
                        {shell.pendingCandidates}
                        <span className="sr-only">件の判断待ち</span>
                      </span>
                    )}
                  {item.href === "/admin/interviews" &&
                    shell.pendingInterviewResponses > 0 && (
                      <span className="rounded-full bg-danger px-2 text-xs font-bold text-primary-ink">
                        {shell.pendingInterviewResponses}
                        <span className="sr-only">件の確認待ち</span>
                      </span>
                    )}
                  {item.href === "/admin/error-reports" &&
                    shell.openErrorReports > 0 && (
                      <span className="rounded-full bg-danger px-2 text-xs font-bold text-primary-ink">
                        {shell.openErrorReports}
                        <span className="sr-only">件の未対応</span>
                      </span>
                    )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* biome-ignore lint/a11y/useSemanticElements: <output> には段落を入れられないため */}
      <div role="status" className="empty:hidden">
        {notice && (
          <div
            className={
              notice.tone === "success"
                ? "flex gap-2 rounded border border-primary bg-surface-muted px-3 py-2 text-sm"
                : "flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution"
            }
          >
            {notice.tone === "success" ? (
              <CircleCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-primary"
              />
            ) : (
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
            )}
            <div className="space-y-1">
              {notice.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-bold">{title}</h1>
          {description && (
            <div className="text-sm text-ink-muted">{description}</div>
          )}
        </div>
        {actions}
      </div>

      {children}
    </div>
  );
}
