import { CircleAlert, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import type { FormObject } from "#src/features/admin/shared/utils/form-entries.ts";
import { formatMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import {
  MAX_AI_DRAFT_BATCH_BILLS,
  MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH,
  MAX_AI_DRAFT_BATCH_SOURCES,
  MAX_AI_DRAFT_BATCH_TOTAL_SOURCE_TEXT_LENGTH,
} from "../../shared/types/ai-draft-batch-values.ts";
import { batchStartConfirmation } from "../../shared/utils/ai-draft-batch-views.ts";
import { AddSourceButton, SourceRowFields } from "./ai-draft-start-form.tsx";

export type AiDraftBatchCandidateView = {
  id: number;
  numberLabel: string;
  title: string;
  /** 「解説あり」「AI の下書きあり」「作成中」などの印。 */
  marks: string[];
  defaultSelected: boolean;
};

export type AiDraftBatchStartFormData = {
  session: { id: number; name: string };
  candidates: AiDraftBatchCandidateView[];
  /** 既定の対象のうち、上限を超えて選ばなかった数。 */
  overflow: number;
  costPerBill: {
    microUsd: number;
    basis: "recent" | "fallback";
    samples: number;
  };
  costLimitMicroUsd: number;
  /** 足りない環境変数の名前。そろっていれば空。 */
  missing: string[];
};

function filledSourceCount(data: FormObject): number {
  const sources = Array.isArray(data.sources) ? data.sources : [];
  return sources.filter(
    (row) =>
      typeof row === "object" &&
      !Array.isArray(row) &&
      typeof row.text === "string" &&
      row.text.trim() !== ""
  ).length;
}

/**
 * 会期の議案の解説の下書きを、AI にまとめて作らせるフォーム。対象の議案（既定は、解説も AI の
 * 下書きの候補もない議案）を選び、会期の資料を貼って起動する。起動の前に、件数と費用の目安を
 * 確認の画面に出す。キーがなければ、足りない設定の名前を出し、起動のボタンを出さない。
 */
export function AiDraftBatchStartForm({
  data,
}: {
  data: AiDraftBatchStartFormData;
}) {
  const [selected, setSelected] = useState<Set<number>>(
    () =>
      new Set(
        data.candidates
          .filter((candidate) => candidate.defaultSelected)
          .map((candidate) => candidate.id)
      )
  );
  // JavaScript が動かなくても1件は送れるように、行を1つ置いておく。
  const [keys, setKeys] = useState<number[]>([0]);
  const [nextKey, setNextKey] = useState(1);
  const count = selected.size;
  const perBill = data.costPerBill.microUsd;
  return (
    <ActionForm
      action="/admin/ai-drafts/batch?start"
      label="まとめて作らせる"
      fields={["sessionId", "billIds", "sources"]}
      confirm={(formData) =>
        batchStartConfirmation({
          sessionName: data.session.name,
          count: Array.isArray(formData.billIds) ? formData.billIds.length : 0,
          costPerBillMicroUsd: perBill,
          costLimitMicroUsd: data.costLimitMicroUsd,
          sourceCount: filledSourceCount(formData),
        })
      }
      className="space-y-6"
    >
      <input type="hidden" name="sessionId" value={data.session.id} />

      <fieldset className="space-y-2">
        <legend className="text-base font-bold">下書きを作る議案</legend>
        <p className="text-sm text-ink-muted">
          はじめは、解説も AI
          の下書きの候補もない議案を選んであります（番号の順に
          {MAX_AI_DRAFT_BATCH_BILLS}件まで）。一度に選べるのは
          {MAX_AI_DRAFT_BATCH_BILLS}件までです。
        </p>
        {data.overflow > 0 && (
          <p className="text-sm text-caution">
            ほかに{data.overflow}
            件、まだ下書きのない議案があります。この作成が終わってから、もう一度この画面を開くと選ばれます。
          </p>
        )}
        <FieldError name="billIds" />
        {data.candidates.length === 0 ? (
          <p className="rounded bg-surface-muted p-4 text-sm">
            この会期には、まだ議案がありません。
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {data.candidates.map((candidate) => {
              const id = `batch-bill-${candidate.id}`;
              return (
                <li key={candidate.id} className="flex items-start gap-3 py-2">
                  <input
                    id={id}
                    type="checkbox"
                    name="billIds[]"
                    value={candidate.id}
                    defaultChecked={candidate.defaultSelected}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setSelected((current) => {
                        const next = new Set(current);
                        if (checked) {
                          next.add(candidate.id);
                        } else {
                          next.delete(candidate.id);
                        }
                        return next;
                      });
                    }}
                    className="mt-1 size-5 shrink-0"
                  />
                  <label htmlFor={id} className="min-w-0 flex-1 text-sm">
                    <span className="mr-2 whitespace-nowrap text-ink-muted">
                      {candidate.numberLabel}
                    </span>
                    <span className="font-bold">{candidate.title}</span>
                    {candidate.marks.length > 0 && (
                      <span className="ml-2 text-xs text-ink-muted">
                        （{candidate.marks.join("・")}）
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-base font-bold">会期の資料</legend>
        <p className="text-sm text-ink-muted">
          県の資料（提出予定条例案の概要、補正予算案のポイント、知事議案説明要旨など）の本文を、PDF
          や Web ページから写して貼ります。同じ資料を、議案ごとに AI
          に渡します。1件
          {MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH.toLocaleString("ja-JP")}
          字まで、合わせて
          {MAX_AI_DRAFT_BATCH_TOTAL_SOURCE_TEXT_LENGTH.toLocaleString("ja-JP")}
          字まで、{MAX_AI_DRAFT_BATCH_SOURCES}
          件まで。議案の番号・件名・議決などは、貼らなくても議案ごとに渡します。貼った本文は、作り終えたら消します。
        </p>
        <FieldError name="sources" />
        <ol className="space-y-2">
          {keys.map((key, index) => (
            <SourceRowFields
              key={key}
              index={index}
              removable={keys.length > 1}
              onRemove={() =>
                setKeys((current) => current.filter((item) => item !== key))
              }
              maxTextLength={MAX_AI_DRAFT_BATCH_SOURCE_TEXT_LENGTH}
              textLabel="資料の本文（会期の資料を、議案に関わる部分を中心に貼る）"
              textRows={10}
            />
          ))}
        </ol>
        <AddSourceButton
          disabled={keys.length >= MAX_AI_DRAFT_BATCH_SOURCES}
          onAdd={() => {
            setKeys((current) => [...current, nextKey]);
            setNextKey((value) => value + 1);
          }}
        />
      </fieldset>

      <section
        aria-labelledby="batch-estimate-heading"
        className="space-y-1 rounded bg-surface-muted p-3 text-sm"
      >
        <h3 id="batch-estimate-heading" className="font-bold">
          費用の目安
        </h3>
        <p aria-live="polite">
          選んでいる議案 {count}件 × 1件 {formatMicroUsd(perBill)} ＝{" "}
          <strong>{formatMicroUsd(count * perBill)}</strong>
        </p>
        <p className="text-ink-muted">
          1件の目安は、
          {data.costPerBill.basis === "recent"
            ? `最近 AI に作らせた${data.costPerBill.samples}件の平均です`
            : "まだ記録がないため、決めておいた値です"}
          。合計が {formatMicroUsd(data.costLimitMicroUsd)}{" "}
          に達したら、残りは作らずに止めます。
        </p>
      </section>

      {data.missing.length > 0 ? (
        <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-bold">
              AI を呼ぶための設定がされていないため、使えません。
            </p>
            <p>
              足りない設定: {data.missing.join("、")}
              。運営者が、このサイトの Worker の secret
              に入れると使えるようになります（AGENTS.md の「secret」）。
            </p>
          </div>
        </div>
      ) : (
        <SubmitButton variant="primary">
          <Sparkles aria-hidden="true" className="size-4" />
          選んだ議案の下書きを、AI にまとめて作らせる
        </SubmitButton>
      )}
    </ActionForm>
  );
}
