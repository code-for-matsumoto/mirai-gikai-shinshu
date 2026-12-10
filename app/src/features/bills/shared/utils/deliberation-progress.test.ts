import { describe, expect, it } from "vitest";
import { buildDeliberationProgress } from "./deliberation-progress.ts";

const noBill = { introducedOn: null, decidedOn: null, result: null };

function states(stages: ReturnType<typeof buildDeliberationProgress>) {
  return stages.map((stage) => [stage.step, stage.state]);
}

describe("buildDeliberationProgress", () => {
  it("4つの段階を、決まった順に返す", () => {
    expect(
      buildDeliberationProgress(noBill, [], "pending").map((s) => s.step)
    ).toEqual(["introduced", "referred", "committee_decided", "decided"]);
  });

  it("上程だけ済んだ審議中の議案は、上程が「いまここ」で、あとは「これから」", () => {
    const stages = buildDeliberationProgress(
      { ...noBill, introducedOn: "2026-11-26" },
      [],
      "pending"
    );
    expect(states(stages)).toEqual([
      ["introduced", "current"],
      ["referred", "upcoming"],
      ["committee_decided", "upcoming"],
      ["decided", "upcoming"],
    ]);
    expect(stages[0].records).toEqual([
      { occurredOn: "2026-11-26", committeeName: null, result: null },
    ]);
  });

  it("経過の行がそろっていれば、すべて済み。複数の委員会への付託をまとめる", () => {
    const stages = buildDeliberationProgress(
      {
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "passed",
      },
      [
        {
          step: "introduced",
          occurredOn: "2026-09-24",
          committeeName: null,
          result: null,
        },
        {
          step: "referred",
          occurredOn: "2026-10-06",
          committeeName: "総務企画警察委員会",
          result: null,
        },
        {
          step: "referred",
          occurredOn: "2026-10-06",
          committeeName: "農政林務委員会",
          result: null,
        },
        {
          step: "committee_decided",
          occurredOn: "2026-10-09",
          committeeName: "農政林務委員会",
          result: "passed",
        },
        {
          step: "decided",
          occurredOn: "2026-10-14",
          committeeName: null,
          result: "passed",
        },
      ],
      "adopted"
    );
    expect(states(stages)).toEqual([
      ["introduced", "done"],
      ["referred", "done"],
      ["committee_decided", "done"],
      ["decided", "done"],
    ]);
    expect(stages[1].records.map((r) => r.committeeName)).toEqual([
      "総務企画警察委員会",
      "農政林務委員会",
    ]);
  });

  it("議決済みで委員会の記録がなければ、その段階は「記録なし」", () => {
    const stages = buildDeliberationProgress(
      {
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "passed",
      },
      [],
      "adopted"
    );
    expect(states(stages)).toEqual([
      ["introduced", "done"],
      ["referred", "not_recorded"],
      ["committee_decided", "not_recorded"],
      ["decided", "done"],
    ]);
    expect(stages[3].records[0]).toEqual({
      occurredOn: "2026-10-14",
      committeeName: null,
      result: "passed",
    });
  });

  it("上程日のない議員提出議案は、上程も「記録なし」", () => {
    expect(
      states(
        buildDeliberationProgress(
          {
            introducedOn: null,
            decidedOn: "2026-12-04",
            result: "passed_as_is",
          },
          [],
          "adopted"
        )
      )
    ).toEqual([
      ["introduced", "not_recorded"],
      ["referred", "not_recorded"],
      ["committee_decided", "not_recorded"],
      ["decided", "done"],
    ]);
  });

  it("継続審査は、本会議の段階が「いまここ」", () => {
    expect(
      states(
        buildDeliberationProgress(
          {
            introducedOn: "2026-09-24",
            decidedOn: "2026-10-14",
            result: "continued",
          },
          [],
          "continued"
        )
      )
    ).toEqual([
      ["introduced", "done"],
      ["referred", "not_recorded"],
      ["committee_decided", "not_recorded"],
      ["decided", "current"],
    ]);
  });

  it("採決のない報告は、上程より後が「対象外」", () => {
    expect(
      states(
        buildDeliberationProgress(
          { ...noBill, introducedOn: "2026-09-24" },
          [],
          "reported"
        )
      )
    ).toEqual([
      ["introduced", "done"],
      ["referred", "not_applicable"],
      ["committee_decided", "not_applicable"],
      ["decided", "not_applicable"],
    ]);
  });

  it("記録がひとつもない審議中の議案は、すべて「これから」", () => {
    expect(
      buildDeliberationProgress(noBill, [], "pending").map((s) => s.state)
    ).toEqual(["upcoming", "upcoming", "upcoming", "upcoming"]);
  });
});
