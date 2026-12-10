import type { AssemblySessionKind } from "../types/assembly-session-values.ts";

/** 会期の種別の表示名。 */
export const ASSEMBLY_SESSION_KIND_LABELS: Record<AssemblySessionKind, string> =
  {
    regular: "定例会",
    extraordinary: "臨時会",
  };
