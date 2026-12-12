import { BillDetailView } from "#src/features/bills/client/components/bill-detail-view.tsx";
import type { Props } from "./[billSlug].server.ts";

export default function BillPage({
  interviewOpen,
  interviewReportPublished,
  ...props
}: Props) {
  return (
    <BillDetailView
      {...props}
      showErrorReport
      showInterview={interviewOpen}
      showInterviewReport={interviewReportPublished}
    />
  );
}
