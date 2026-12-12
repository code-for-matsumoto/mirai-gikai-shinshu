import { CircleAlert, LoaderCircle, RotateCw, Sparkles } from "lucide-react";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { InterviewReportStartDecision } from "../../shared/utils/interview-report-material.ts";

export type InterviewReportStartData = {
  modelId: string;
  /** 足りない環境変数の名前。そろっていれば空。 */
  missing: string[];
  running: { startedAt: string; actorName: string } | null;
  material: {
    responseCount: number;
    materialLength: number;
    decision: InterviewReportStartDecision;
    /** 1回の費用の目安（「$0.12」）。単価が分からなければ「不明」。 */
    estimatedCost: string;
    limits: {
      fewResponses: number;
      /** レポートを公開できる、もとにした回答の最低の数。 */
      minPublishResponses: number;
      maxResponses: number;
      maxLength: number;
    };
  };
};

function cannotStartText(
  reason: Extract<InterviewReportStartDecision, { ok: false }>["reason"],
  limits: InterviewReportStartData["material"]["limits"]
): string {
  switch (reason) {
    case "no_responses":
      return "「含める」とした回答がないため、作れません。回答を読んで、レポートに含めるものを選んでください。";
    case "too_many_responses":
      return `「含める」とした回答が${limits.maxResponses}件より多いため、作れません（一部だけで作ることはしません）。`;
    case "too_long":
      return `「含める」とした回答の文字数が、合わせて${limits.maxLength.toLocaleString("ja-JP")}字より多いため、作れません（一部だけで作ることはしません）。`;
  }
}

/**
 * レポートの画面の「AI に作らせる」。材料の数・費用の目安・作成中の表示。
 * できたレポートは書きかけの版を置き換える（公開している版は、公開し直すまで変わらない）。
 */
export function InterviewReportStartPanel({
  interviewId,
  data,
  hasReport,
  reloadPath,
  now,
}: {
  interviewId: number;
  data: InterviewReportStartData;
  /** すでに書きかけの版があるか（あれば、置き換えることを確認の画面で知らせる）。 */
  hasReport: boolean;
  reloadPath: string;
  now: Date;
}) {
  const { material } = data;
  return (
    <div className="space-y-3">
      <p className="text-sm">
        「含める」とした回答だけをもとに、AI（{data.modelId}
        ）がレポートの下書きを作ります。いま「含める」としている回答は
        <strong>{material.responseCount}件</strong>（合わせて
        {material.materialLength.toLocaleString("ja-JP")}
        字）です。1回の費用の目安は {material.estimatedCost} です。
      </p>
      {material.decision.ok &&
        material.responseCount < material.limits.minPublishResponses && (
          <p className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm font-bold text-caution">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            「含める」とした回答が{material.limits.minPublishResponses}
            件より少ないので、作れても公開はできません（もとにした回答が
            {material.limits.minPublishResponses}
            件より少ないレポートは公開しない決まりです）。
          </p>
        )}
      {material.decision.ok && material.decision.fewResponses && (
        <p className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          「含める」とした回答が{material.limits.fewResponses}
          件より少ないです。作れますが、少ない回答から全体の傾向のように読まれないよう、公開する前に「読むときの注意」を確かめてください。
        </p>
      )}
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
      ) : data.running ? (
        <div className="flex flex-col gap-3 rounded border border-primary bg-surface-muted px-3 py-2 text-sm sm:flex-row sm:items-center">
          <LoaderCircle
            aria-hidden="true"
            className="hidden size-4 shrink-0 animate-spin text-primary sm:block"
          />
          <p className="min-w-0 sm:flex-1">
            レポートを作っています（{data.running.actorName}が
            {formatJapanDateTime(data.running.startedAt, now)}
            に始めました）。ふつうは数分で終わります。終わるまで、新しく起動できません。
          </p>
          <a
            href={reloadPath}
            className={`${buttonClassName("secondary")} self-start sm:self-auto`}
          >
            <RotateCw aria-hidden="true" className="size-4" />
            読み込み直す
          </a>
        </div>
      ) : !material.decision.ok ? (
        <p className="rounded bg-surface-muted p-3 text-sm">
          {cannotStartText(material.decision.reason, material.limits)}
        </p>
      ) : (
        <ActionForm
          action="/admin/interviews/[id]/report?start"
          params={{ id: String(interviewId) }}
          label="AI にレポートを作らせる"
          confirm={{
            title: "AI にレポートを作らせますか",
            body: [
              `「含める」とした回答${material.responseCount}件を、AI Gateway を通して AI の会社（Anthropic）に送り、レポートの下書きを作らせます。費用の目安は ${material.estimatedCost} です。`,
              hasReport
                ? "できたレポートは、いまの書きかけの版を置き換えます（直した内容は残りません）。公開しているレポートは、公開し直すまで変わりません。"
                : "できたレポートは書きかけの版に入ります。公開はしません。",
            ],
            confirmLabel: "作らせる",
          }}
        >
          <SubmitButton variant="primary">
            <Sparkles aria-hidden="true" className="size-4" />
            AI にレポートを作らせる
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
