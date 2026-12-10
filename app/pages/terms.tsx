import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import { TERMS } from "#src/features/site-policies/shared/data/terms.ts";

export default function TermsPage() {
  return <PolicyDocumentView document={TERMS} />;
}
