import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import { EDITORIAL_POLICY } from "#src/features/site-policies/shared/data/editorial-policy.ts";

export default function EditorialPolicyPage() {
  return <PolicyDocumentView document={EDITORIAL_POLICY} />;
}
