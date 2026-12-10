import { CircleAlert, LoaderCircle, RotateCw } from "lucide-react";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import type { AiDraftRunView } from "../../shared/utils/ai-draft-views.ts";
import { type AiDraftReviewData, AiDraftReview } from "./ai-draft-review.tsx";
import { AiDraftRunList } from "./ai-draft-run-list.tsx";
import { AiDraftStartForm } from "./ai-draft-start-form.tsx";

export type AiDraftPanelData = {
  modelId: string;
  /** 足りない環境変数の名前。そろっていれば空。 */
  missing: string[];
  running: { startedAt: string; actorName: string } | null;
  draft: AiDraftReviewData | null;
  runs: AiDraftRunView[];
};

/**
 * 解説の画面の「AI の下書き」。起動・作成中の表示・できた下書きと出典との対応・実行の記録。
 * できた下書きは候補として残すだけで、取り込むまで解説の書きかけの版は変わらない。
 */
export function AiDraftPanel({
  billId,
  billLabel,
  level,
  levelLabel,
  ai,
  currentRevision,
  reloadPath,
  now,
}: {
  billId: number;
  billLabel: string;
  level: ExplanationLevel;
  levelLabel: string;
  ai: AiDraftPanelData;
  currentRevision: number | null;
  reloadPath: string;
  now: Date;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm">
          貼った資料だけをもとに、AI（{ai.modelId}
          ）が「ふつう」と「くわしく」の両方の下書きを作ります。できた下書きは、下に候補として出るだけです。いま書いてある解説と公開ページは変わりません。貼った本文は、下書きを作る間だけ使い、終わったら消します。
        </p>
        {ai.missing.length > 0 ? (
          <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <div className="space-y-1">
              <p className="font-bold">
                AI を呼ぶための設定がされていないため、使えません。
              </p>
              <p>
                足りない設定: {ai.missing.join("、")}
                。運営者が、このサイトの Worker の secret
                に入れると使えるようになります（AGENTS.md の「secret」）。
              </p>
            </div>
          </div>
        ) : ai.running ? (
          <div className="flex flex-col gap-3 rounded border border-primary bg-surface-muted px-3 py-2 text-sm sm:flex-row sm:items-center">
            <LoaderCircle
              aria-hidden="true"
              className="hidden size-4 shrink-0 animate-spin text-primary sm:block"
            />
            <p className="min-w-0 sm:flex-1">
              下書きを作っています（{ai.running.actorName}が
              {formatJapanDateTime(ai.running.startedAt, now)}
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
        ) : (
          <AiDraftStartForm billId={billId} level={level} />
        )}
      </div>

      <section aria-labelledby="ai-draft-latest-heading" className="space-y-3">
        <h3 id="ai-draft-latest-heading" className="text-base font-bold">
          いちばん新しい下書き（{levelLabel}）
        </h3>
        {ai.draft ? (
          <AiDraftReview
            billId={billId}
            billLabel={billLabel}
            level={level}
            levelLabel={levelLabel}
            draft={ai.draft}
            currentRevision={currentRevision}
            now={now}
          />
        ) : (
          <p className="rounded bg-surface-muted p-4 text-sm">
            まだ下書きはありません。
          </p>
        )}
      </section>

      <section aria-labelledby="ai-draft-runs-heading" className="space-y-3">
        <h3 id="ai-draft-runs-heading" className="text-base font-bold">
          この議案で AI に作らせた記録
        </h3>
        <AiDraftRunList runs={ai.runs} now={now} />
      </section>
    </div>
  );
}
