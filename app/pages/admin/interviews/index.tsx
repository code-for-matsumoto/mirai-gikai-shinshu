import { Link } from "@void/react";
import { CircleAlert, Pause, Play, Plus } from "lucide-react";
import type { Href } from "void/routes";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { SelectField } from "#src/features/admin/client/components/fields.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { INTERVIEW_STATUS_LABELS } from "#src/features/bill-interviews/shared/utils/interview-labels.ts";
import type { Props } from "./index.server.ts";

const linkClass = "text-primary underline underline-offset-4";

export default function AdminInterviewsPage({
  shell,
  intake,
  missing,
  modelIds,
  usage,
  limits,
  interviews,
  candidates,
  now,
}: Props) {
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title="AI インタビュー"
      description={
        <>
          <p>
            議案ごとに、AI
            との対話で、議案に関係する人の声を集めます。インタビューは、公開している議案で、公開している解説があるものに設定でき、管理者が開くまで閉じています。
          </p>
          <p>
            回答（対話と要約）は公開しません。管理者が読み、レポートに含めるかを1件ずつ決めます。保存の期間は決めていません（2026-12-11
            に運営者が決めた）。
          </p>
        </>
      }
    >
      <section aria-labelledby="intake-heading" className="space-y-3">
        <h2 id="intake-heading" className="text-lg font-bold">
          サイト全体の受け付け
        </h2>
        <p>
          いまは
          <strong className={intake.accepting ? "" : "text-danger"}>
            {intake.accepting
              ? "受け付けています"
              : "止めています（どの議案のインタビューも受け付けません）"}
          </strong>
          。
          {intake.updatedAt && (
            <span className="text-sm text-ink-muted">
              （{formatJapanDateTime(intake.updatedAt, nowDate)}に
              {intake.updatedByName ?? "管理者"}が変更）
            </span>
          )}
        </p>
        {intake.accepting ? (
          <ActionForm
            action="/admin/interviews?stopIntake"
            label="受け付けを止める"
            confirm={{
              title: "AI インタビューの受け付けを止めますか",
              body: [
                "すべての議案のインタビューを受け付けなくなり、議案のページの入口も消えます（キャッシュが消えるまで数分かかることがあります）。",
                "答えている途中の人は、送れなくなります。選挙の期間などに使います。",
              ],
              confirmLabel: "受け付けを止める",
              tone: "danger",
            }}
          >
            <SubmitButton>
              <Pause aria-hidden="true" className="size-4" />
              サイト全体で受け付けを止める
            </SubmitButton>
          </ActionForm>
        ) : (
          <ActionForm
            action="/admin/interviews?resumeIntake"
            label="受け付けを再開する"
            confirm={{
              title: "AI インタビューの受け付けを再開しますか",
              body: [
                "開いているインタビューの受け付けを再開し、議案のページに入口を出します。",
              ],
              confirmLabel: "再開する",
            }}
          >
            <SubmitButton variant="primary">
              <Play aria-hidden="true" className="size-4" />
              受け付けを再開する
            </SubmitButton>
          </ActionForm>
        )}
      </section>

      {missing.length > 0 && (
        <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            AI
            を呼ぶための設定がされていないため、開いていても、インタビューの画面で質問を作れません（足りない設定:{" "}
            {missing.join("、")}
            ）。「送る」で届いた回答は保存しますが、AI の確認はできません。
          </p>
        </div>
      )}

      <section aria-labelledby="interview-list-heading" className="space-y-3">
        <h2 id="interview-list-heading" className="text-lg font-bold">
          インタビュー
        </h2>
        {interviews.length === 0 ? (
          <p className="text-ink-muted">まだ設定していません。</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {interviews.map((item) => (
              <li key={item.id} className="space-y-1 py-3">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span
                    className={`rounded-md px-2 text-sm font-bold ${
                      item.status === "open"
                        ? "bg-brand-gradient text-primary-ink"
                        : "bg-surface-muted"
                    }`}
                  >
                    {INTERVIEW_STATUS_LABELS[item.status]}
                  </span>
                  <Link
                    href={`/admin/interviews/${item.id}` as Href}
                    className={`${linkClass} font-bold`}
                  >
                    {item.sessionName} {item.billLabel}
                  </Link>
                </p>
                <p className="text-sm text-ink-muted">
                  回答 {item.responses.total}件（確認待ち{" "}
                  <span
                    className={
                      item.responses.pending > 0 ? "font-bold text-danger" : ""
                    }
                  >
                    {item.responses.pending}
                  </span>
                  ・含める {item.responses.included}・含めない{" "}
                  {item.responses.excluded}）
                  {item.responses.lastSubmittedAt &&
                    `・最後に受け付けた日時 ${formatJapanDateTime(item.responses.lastSubmittedAt, nowDate)}`}
                </p>
                {(!item.billPublished || !item.hasPublishedExplanation) && (
                  <p className="text-sm text-caution">
                    議案か解説が公開されていないため、公開ページには出ていません。
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="interview-create-heading" className="space-y-3">
        <h2 id="interview-create-heading" className="text-lg font-bold">
          インタビューを設定する
        </h2>
        {candidates.length === 0 ? (
          <p className="text-ink-muted">
            設定できる議案がありません（公開している議案で、公開している解説があり、まだ設定していないもの）。
          </p>
        ) : (
          <ActionForm
            action="/admin/interviews?create"
            label="インタビューの設定"
            fields={["billId"]}
            className="space-y-3"
          >
            <SelectField
              id="interview-bill"
              name="billId"
              label="議案"
              defaultValue={null}
              emptyLabel="選んでください"
              options={candidates.map((bill) => ({
                value: bill.id,
                label: bill.label,
              }))}
              hint="閉じたまま作ります。聞きたいことと質問の柱を書いて保存してから開きます。"
            />
            <SubmitButton>
              <Plus aria-hidden="true" className="size-4" />
              作る
            </SubmitButton>
          </ActionForm>
        )}
      </section>

      <section aria-labelledby="interview-usage-heading" className="space-y-3">
        <h2 id="interview-usage-heading" className="text-lg font-bold">
          使った量
        </h2>
        {/* 狭い画面では横に送って読む。キーボードでも送れるよう、領域に名前とフォーカスを付ける。 */}
        <section
          aria-label="AI インタビューの使った量（表）"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: 横に送る表を、キーボードで送れるようにする
          tabIndex={0}
          className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-primary"
        >
          <table className="w-full min-w-[32rem] text-sm">
            <caption className="sr-only">AI インタビューの使った量</caption>
            <thead>
              <tr className="border-b border-line text-left text-ink-muted">
                <th scope="col" className="py-2 pr-3 font-normal">
                  期間
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  AI の呼び出し
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  うち失敗
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  受け付けた回答
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  入力／出力トークン
                </th>
                <th scope="col" className="py-2 font-normal">
                  費用（目安）
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "今日", value: usage.today },
                { label: usage.monthLabel, value: usage.month },
              ].map((row) => (
                <tr key={row.label} className="border-b border-line">
                  <th scope="row" className="py-2 pr-3 text-left font-bold">
                    {row.label}
                  </th>
                  <td className="py-2 pr-3">{row.value.calls}回</td>
                  <td className="py-2 pr-3">{row.value.failed}回</td>
                  <td className="py-2 pr-3">{row.value.submits}件</td>
                  <td className="py-2 pr-3">
                    {row.value.inputTokens}／{row.value.outputTokens}
                  </td>
                  <td className="py-2">{row.value.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <p className="text-sm text-ink-muted">
          モデルは {modelIds.join("、")} です。「AI
          の呼び出し」は、質問・要約・送ったあとの確認・柱の案を合わせた数です。上限は、1人（匿名のセッション）あたり1時間に
          {limits.sessionHourly}回・24時間に{limits.sessionDaily}
          回の質問と要約、24時間に{limits.sessionDailySubmits}
          件の回答、サイト全体で1日（日本時間）に{limits.siteDailyRequests}
          回の質問と要約・{limits.siteDailySubmits}件の回答・費用の目安{" "}
          {limits.siteDailyCost}
          までです（src/features/bill-interviews/shared/utils/interview-settings.ts）。費用の上限に達すると、新しい質問は作りませんが、答え終えた人の「送る」は受け付けます。
        </p>
      </section>
    </AdminShell>
  );
}
