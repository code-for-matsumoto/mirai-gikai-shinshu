import { CorrectionList } from "#src/features/site-policies/client/components/correction-list.tsx";
import { PolicyDocumentView } from "#src/features/site-policies/client/components/policy-document-view.tsx";
import {
  CORRECTION_LIST_SECTION,
  CORRECTIONS_POLICY,
} from "#src/features/site-policies/shared/data/corrections-policy.ts";
import type { Props } from "./corrections.server.ts";

export default function CorrectionsPage({ corrections }: Props) {
  return (
    <PolicyDocumentView
      document={CORRECTIONS_POLICY}
      leadingSections={[
        {
          ...CORRECTION_LIST_SECTION,
          content: <CorrectionList corrections={corrections} />,
        },
      ]}
    />
  );
}
