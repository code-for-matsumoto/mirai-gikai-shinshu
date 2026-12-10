import { Eye } from "lucide-react";
import type { BillPreviewPageData } from "../../server/services/bill-preview-page.ts";
import { EXPLANATION_LEVELS } from "../../shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "../../shared/utils/explanation-labels.ts";

function describeState(
  state: BillPreviewPageData["preview"]["explanations"]["standard"]
): string {
  if (!state) {
    return "まだありません";
  }
  if (state.publishStatus === "draft") {
    return "下書き（公開していません）";
  }
  return state.hasUnpublishedChanges
    ? "公開中。公開していない直しがあります（ここには直したあとを出しています）"
    : "公開中。公開しているものと同じです";
}

/** プレビューのページの上に出す帯。公開ページではないこと、解説の状態を伝える。 */
export function PreviewBanner({
  preview,
}: {
  preview: BillPreviewPageData["preview"];
}) {
  return (
    <aside
      aria-labelledby="preview-banner-heading"
      className="space-y-2 rounded-lg border-2 border-caution-line bg-caution-surface p-4 text-sm leading-relaxed"
    >
      <h2
        id="preview-banner-heading"
        className="flex items-center gap-2 text-base font-bold text-caution"
      >
        <Eye aria-hidden="true" className="size-5" />
        プレビュー（公開の前の確認用）
      </h2>
      <p>
        このページは、公開の前に内容を確かめるためのものです。URL
        を知っている人だけが見られます。URL を広く共有しないでください。
      </p>
      <ul className="list-disc pl-5">
        <li>
          議案:{" "}
          {preview.billPublished ? "公開中" : "下書き（公開していません）"}
        </li>
        {EXPLANATION_LEVELS.map((level) => (
          <li key={level}>
            解説「{EXPLANATION_LEVEL_LABELS[level]}」:{" "}
            {describeState(preview.explanations[level])}
          </li>
        ))}
      </ul>
    </aside>
  );
}
