import { CorrectionList } from "#src/features/site-policies/client/components/correction-list.tsx";
import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import { CORRECTIONS } from "#src/features/site-policies/shared/data/corrections.ts";
import {
  CORRECTION_LIST_SECTION,
  CORRECTIONS_POLICY,
} from "#src/features/site-policies/shared/data/corrections-policy.ts";

export default function CorrectionsPage() {
  return (
    <PolicyDocumentView
      document={CORRECTIONS_POLICY}
      leadingSections={[
        {
          ...CORRECTION_LIST_SECTION,
          content: <CorrectionList corrections={CORRECTIONS} />,
        },
      ]}
    />
  );
}
