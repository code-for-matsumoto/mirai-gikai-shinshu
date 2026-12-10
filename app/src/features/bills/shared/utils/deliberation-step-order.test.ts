import { describe, expect, it } from "vitest";
import type { BillDeliberationStep } from "../types/bill-values.ts";
import { compareDeliberationSteps } from "./deliberation-step-order.ts";

type Step = { occurredOn: string; step: BillDeliberationStep; label: string };

describe("compareDeliberationSteps", () => {
  it("日付の順に並べる", () => {
    const steps: Step[] = [
      { occurredOn: "2026-12-11", step: "decided", label: "採決" },
      { occurredOn: "2026-11-26", step: "introduced", label: "上程" },
      { occurredOn: "2026-12-08", step: "committee_decided", label: "委員会" },
    ];

    expect(steps.sort(compareDeliberationSteps).map((s) => s.label)).toEqual([
      "上程",
      "委員会",
      "採決",
    ]);
  });

  it("同じ日は、上程 → 付託 → 委員会採決 → 本会議採決 の順にする", () => {
    const steps: Step[] = [
      { occurredOn: "2026-03-12", step: "decided", label: "採決" },
      { occurredOn: "2026-03-12", step: "introduced", label: "上程" },
    ];

    expect(steps.sort(compareDeliberationSteps).map((s) => s.label)).toEqual([
      "上程",
      "採決",
    ]);
  });

  it("同じ日の同じ段階は、元の順のまま", () => {
    const steps: Step[] = [
      { occurredOn: "2026-12-04", step: "referred", label: "総務企画警察" },
      { occurredOn: "2026-12-04", step: "referred", label: "農政林務" },
      { occurredOn: "2026-11-26", step: "introduced", label: "上程" },
    ];

    expect(steps.sort(compareDeliberationSteps).map((s) => s.label)).toEqual([
      "上程",
      "総務企画警察",
      "農政林務",
    ]);
  });
});
