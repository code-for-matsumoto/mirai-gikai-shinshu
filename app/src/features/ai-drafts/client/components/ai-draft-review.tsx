import { CircleAlert, CircleCheck, Download } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { MarkdownContent } from "#src/features/bill-explanations/client/components/markdown-content.tsx";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import type { MarkdownBlock } from "#src/features/bill-explanations/shared/utils/explanation-markdown.ts";
import type {
  AiDraftClaim,
  AiDraftSource,
} from "../../shared/types/ai-draft-values.ts";

export type AiDraftReviewData = {
  id: number;
  headline: string;
  summary: string;
  bodyBlocks: MarkdownBlock[];
  claims: AiDraftClaim[];
  gaps: string[];
  createdAt: string;
  importedAt: string | null;
  importedByName: string | null;
  modelId: string;
  actorName: string;
  sources: AiDraftSource[];
};

/** 出典の番号の表示名。0 は、DB の議案の基本情報（会期・番号・件名・議決など）。 */
function sourceName(number: number, sources: AiDraftSource[]): string {
  if (number === 0) {
    return "議案の基本情報";
  }
  return sources[number - 1]?.title ?? "";
}

function ClaimRow({
  claim,
  sources,
}: {
  claim: AiDraftClaim;
  sources: AiDraftSource[];
}) {
  const unsupported = claim.sourceNumbers.length === 0;
  const warned = unsupported || !claim.excerptFound;
  return (
    <li
      className={`grid gap-2 p-3 sm:grid-cols-2 sm:gap-4 ${warned ? "bg-caution-surface" : ""}`}
    >
      <div className="space-y-1">
        <p className="text-xs text-ink-muted" aria-hidden="true">
          解説の記述
        </p>
        <p className="text-sm">
          <span className="sr-only">解説の記述: </span>
          {claim.statement}
        </p>
      </div>
      <div className="space-y-1">
        <p className="text-xs text-ink-muted" aria-hidden="true">
          もとにした出典の箇所
        </p>
        <p className="text-sm">
          <span className="sr-only">もとにした出典: </span>
          {unsupported
            ? "出典の番号がない"
            : claim.sourceNumbers
                .map((number) => `[${number}] ${sourceName(number, sources)}`)
                .join("、")}
        </p>
        {claim.excerpt && (
          <blockquote className="border-l-4 border-line pl-2 text-sm text-ink-muted">
            {claim.excerpt}
          </blockquote>
        )}
        <p
          className={`inline-flex items-center gap-1 text-xs font-bold ${warned ? "text-caution" : "text-ink-muted"}`}
        >
          {warned ? (
            <CircleAlert aria-hidden="true" className="size-3.5" />
          ) : (
            <CircleCheck aria-hidden="true" className="size-3.5" />
          )}
          {unsupported
            ? "出典を示していません。資料で確かめてください"
            : claim.excerptFound
              ? "この文が出典の中に見つかりました"
              : "この文が出典の中に見つかりません。資料で確かめてください"}
        </p>
      </div>
    </li>
  );
}

/**
 * AI が作った下書き（候補）と、出典との対応。取り込むと、解説の書きかけの版を置き換える
 * （公開はしない。公開は、公開の前に確かめる項目を見てから行う）。
 */
export function AiDraftReview({
  billId,
  billLabel,
  level,
  levelLabel,
  draft,
  currentRevision,
  now,
}: {
  billId: number;
  billLabel: string;
  level: ExplanationLevel;
  levelLabel: string;
  draft: AiDraftReviewData;
  /** いまの解説の書きかけの版の版数。まだ解説がなければ null。 */
  currentRevision: number | null;
  now: Date;
}) {
  const nowDate = now;
  const warnings = draft.claims.filter(
    (claim) => claim.sourceNumbers.length === 0 || !claim.excerptFound
  ).length;
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        {formatJapanDateTime(draft.createdAt, nowDate)} に作成（
        {draft.actorName}・{draft.modelId}）
        {draft.importedAt &&
          `・${formatJapanDateTime(draft.importedAt, nowDate)} に${draft.importedByName ?? ""}が取り込み済み`}
      </p>

      <div className="space-y-3 rounded border border-line p-4">
        <p className="text-xs font-bold text-ink-muted">
          AI の下書き（{levelLabel}・まだ解説には入っていません）
        </p>
        <p className="text-lg font-bold">{draft.headline}</p>
        <p className="text-sm">{draft.summary}</p>
        <MarkdownContent blocks={draft.bodyBlocks} />
      </div>

      <section aria-labelledby="ai-draft-claims-heading" className="space-y-2">
        <h4 id="ai-draft-claims-heading" className="font-bold">
          出典との対応
        </h4>
        <p className="text-sm text-ink-muted">
          解説の記述ごとに、AI
          が示した出典の箇所を並べています。抜き出した文が、渡した資料の中に実際にあるかを機械で確かめています（言い換えまでは確かめません）。
          {warnings > 0 &&
            `確かめてほしい記述が${warnings}件あります（色の付いた行）。`}
        </p>
        {draft.claims.length === 0 ? (
          <p className="rounded bg-caution-surface p-3 text-sm text-caution">
            出典との対応が返ってきませんでした。すべての記述を資料で確かめてください。
          </p>
        ) : (
          <ul className="divide-y divide-line rounded border border-line">
            {draft.claims.map((claim, index) => (
              <ClaimRow
                // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
                key={index}
                claim={claim}
                sources={draft.sources}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ai-draft-gaps-heading" className="space-y-2">
        <h4 id="ai-draft-gaps-heading" className="font-bold">
          資料になかったこと・確かめられなかったこと
        </h4>
        {draft.gaps.length === 0 ? (
          <p className="text-sm text-ink-muted">AI からの指摘はありません。</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {draft.gaps.map((gap, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
              <li key={index}>{gap}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ai-draft-sources-heading" className="space-y-2">
        <h4 id="ai-draft-sources-heading" className="font-bold">
          渡した出典
        </h4>
        <ol className="space-y-1 text-sm">
          <li>[0] 議案の基本情報（この管理画面の議案の内容）</li>
          {draft.sources.map((source, index) => (
            <li key={`${source.url}-${index}`}>
              [{index + 1}] {source.publisher}「
              <ExternalLink href={source.url}>{source.title}</ExternalLink>」（
              {source.checkedOn} に確認）
            </li>
          ))}
        </ol>
      </section>

      <ActionForm
        action="/admin/bills/[id]/explanations/[level]?importAiDraft"
        params={{ id: String(billId), level }}
        label="AI の下書きの取り込み"
        fields={["draftId", "checkedRevision"]}
        confirm={{
          title: `AI の下書きを「${levelLabel}」の解説に取り込みますか`,
          body: [
            currentRevision === null
              ? `${billLabel}の「${levelLabel}」の解説の書きかけの版を、この下書きで作ります。`
              : `${billLabel}の「${levelLabel}」の解説の書きかけの版（いま書いてある見出し・要約・本文・出典）を、この下書きで置き換えます。いまの書きかけの版は残りません。`,
            "「どう作ったか」は「AI の下書きをもとにした」になります。公開ページは変わりません。公開は、内容を直し、公開の前に確かめる項目を見てから行います。",
          ],
          confirmLabel: "取り込む",
          tone: currentRevision === null ? "default" : "danger",
        }}
        className="space-y-2"
      >
        <input type="hidden" name="draftId" value={String(draft.id)} />
        <input
          type="hidden"
          name="checkedRevision"
          value={String(currentRevision ?? 0)}
        />
        <SubmitButton variant="secondary">
          <Download aria-hidden="true" className="size-4" />
          この下書きを解説に取り込む（書きかけの版を置き換える）
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
