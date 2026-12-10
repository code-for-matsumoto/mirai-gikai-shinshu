import { PetitionDetailView } from "#src/features/petitions/client/components/petition-detail-view.tsx";
import type { Props } from "./[petitionSlug].server.ts";

export default function PetitionPage(props: Props) {
  return <PetitionDetailView {...props} />;
}
