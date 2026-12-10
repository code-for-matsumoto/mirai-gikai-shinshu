import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import { PRIVACY_POLICY } from "#src/features/site-policies/shared/data/privacy-policy.ts";

export default function PrivacyPage() {
  return <PolicyDocumentView document={PRIVACY_POLICY} />;
}
