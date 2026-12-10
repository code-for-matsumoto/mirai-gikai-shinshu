import { PetitionListView } from "#src/features/petitions/client/components/petition-list-view.tsx";
import type { Props } from "./index.server.ts";

export default function SessionPetitionsPage(props: Props) {
  return <PetitionListView {...props} />;
}
