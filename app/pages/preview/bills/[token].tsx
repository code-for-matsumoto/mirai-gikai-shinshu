import { PreviewBanner } from "#src/features/bill-explanations/client/components/preview-banner.tsx";
import { BillDetailView } from "#src/features/bills/client/components/bill-detail-view.tsx";
import type { Props } from "./[token].server.ts";

export default function BillPreviewPage({ preview, ...page }: Props) {
  return (
    <div className="space-y-6">
      <PreviewBanner preview={preview} />
      <BillDetailView {...page} />
    </div>
  );
}
