import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import { DISCLAIMER } from "#src/features/site-policies/shared/data/disclaimer.ts";

export default function DisclaimerPage() {
  return <PolicyDocumentView document={DISCLAIMER} />;
}
