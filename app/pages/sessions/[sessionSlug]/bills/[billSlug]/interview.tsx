import { InterviewPageView } from "#src/features/bill-interviews/client/components/interview-page-view.tsx";
import type { Props } from "./interview.server.ts";

export default function BillInterviewPage(props: Props) {
  return <InterviewPageView {...props} />;
}
