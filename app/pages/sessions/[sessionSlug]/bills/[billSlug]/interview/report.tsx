import { InterviewReportPageView } from "#src/features/bill-interviews/client/components/interview-report-page-view.tsx";
import type { Props } from "./report.server.ts";

export default function BillInterviewReportPage(props: Props) {
  return <InterviewReportPageView {...props} />;
}
