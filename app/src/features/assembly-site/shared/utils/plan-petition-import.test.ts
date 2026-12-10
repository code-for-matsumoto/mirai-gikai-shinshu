import { describe, expect, it } from "vitest";
import {
  type ExistingPetition,
  type IncomingPetition,
  planPetitionImport,
} from "./plan-petition-import.ts";

const PAGE_URL = "https://www.pref.nagano.lg.jp/gikai/seig.html";

function incoming(overrides: Partial<IncomingPetition> = {}): IncomingPetition {
  return {
    sessionId: 1,
    kind: "chinjo",
    number: 10,
    title: "見本の件名",
    result: null,
    decidedOn: null,
    ...overrides,
  };
}

function existing(overrides: Partial<ExistingPetition> = {}): ExistingPetition {
  return {
    id: 100,
    sessionId: 1,
    kind: "chinjo",
    number: 10,
    title: "見本の件名",
    titleSetManually: false,
    result: null,
    decidedOn: null,
    sourceUrl: PAGE_URL,
    publishStatus: "draft",
    ...overrides,
  };
}

function plan(input: {
  incoming: IncomingPetition[];
  existingPetitions?: ExistingPetition[];
  existingCandidates?: Parameters<
    typeof planPetitionImport
  >[0]["existingCandidates"];
}) {
  return planPetitionImport({
    pageUrl: PAGE_URL,
    incoming: input.incoming,
    existingPetitions: input.existingPetitions ?? [],
    existingCandidates: input.existingCandidates ?? [],
  });
}

describe("planPetitionImport", () => {
  it("DB にないものは下書きで作る。結果がなければ決まった日も持たない", () => {
    const result = plan({
      incoming: [
        incoming(),
        incoming({
          kind: "seigan",
          number: 3,
          result: "adopted",
          decidedOn: "2026-07-03",
        }),
        incoming({ number: 11, decidedOn: "2026-07-03" }),
      ],
    });
    expect(result.creates).toEqual([
      {
        sessionId: 1,
        kind: "chinjo",
        number: 10,
        title: "見本の件名",
        result: null,
        decidedOn: null,
        sourceUrl: PAGE_URL,
      },
      {
        sessionId: 1,
        kind: "seigan",
        number: 3,
        title: "見本の件名",
        result: "adopted",
        decidedOn: "2026-07-03",
        sourceUrl: PAGE_URL,
      },
      {
        sessionId: 1,
        kind: "chinjo",
        number: 11,
        title: "見本の件名",
        result: null,
        decidedOn: null,
        sourceUrl: PAGE_URL,
      },
    ]);
  });

  it("同じページに同じ番号が2度出たら、最初のものだけを使う", () => {
    const result = plan({
      incoming: [incoming(), incoming({ title: "2度目" })],
    });
    expect(result.creates).toHaveLength(1);
    expect(result.creates[0].title).toBe("見本の件名");
  });

  it("下書きは読んだ内容で更新する", () => {
    const result = plan({
      incoming: [
        incoming({
          title: "直った件名",
          result: "adopted",
          decidedOn: "2026-07-03",
        }),
      ],
      existingPetitions: [existing()],
    });
    expect(result.updates).toEqual([
      {
        petitionId: 100,
        values: {
          title: "直った件名",
          result: "adopted",
          decidedOn: "2026-07-03",
        },
      },
    ]);
    expect(result.creates).toEqual([]);
  });

  it("手で直した件名は、読んだ件名で戻さない", () => {
    const result = plan({
      incoming: [incoming({ title: "読んだ件名" })],
      existingPetitions: [
        existing({ title: "（個人名を省略）の件名", titleSetManually: true }),
      ],
    });
    expect(result.updates).toEqual([]);
    expect(result.unchanged).toBe(1);
  });

  it("審査中（結果が空）として読んでも、DB の結果を残す", () => {
    const result = plan({
      incoming: [incoming()],
      existingPetitions: [
        existing({ result: "continued", decidedOn: "2026-07-03" }),
      ],
    });
    expect(result.updates).toEqual([]);
    expect(result.unchanged).toBe(1);
  });

  it("継続審査のあとの最終の結果で更新し、前の会期の「継続審査」では戻さない", () => {
    const later = plan({
      incoming: [incoming({ result: "adopted", decidedOn: "2026-10-09" })],
      existingPetitions: [
        existing({ result: "continued", decidedOn: "2026-07-03" }),
      ],
    });
    expect(later.updates).toEqual([
      {
        petitionId: 100,
        values: { result: "adopted", decidedOn: "2026-10-09" },
      },
    ]);

    const earlier = plan({
      incoming: [incoming({ result: "continued", decidedOn: "2026-07-03" })],
      existingPetitions: [
        existing({ result: "adopted", decidedOn: "2026-10-09" }),
      ],
    });
    expect(earlier.updates).toEqual([]);
    expect(earlier.unchanged).toBe(1);
  });

  it("公開済みは書き換えず、違いを変更の候補にする", () => {
    const result = plan({
      incoming: [incoming({ result: "rejected", decidedOn: "2026-07-03" })],
      existingPetitions: [existing({ publishStatus: "published" })],
    });
    expect(result.updates).toEqual([]);
    expect(result.candidateCreates).toEqual([
      {
        petitionId: 100,
        changes: [
          { field: "result", from: null, to: "rejected" },
          { field: "decidedOn", from: null, to: "2026-07-03" },
        ],
      },
    ]);
  });

  it("判断待ちの候補は、同じ違いなら残し、違えば置き換え、なくなれば消す", () => {
    const published = existing({ publishStatus: "published" });
    const pending = {
      id: 7,
      petitionId: 100,
      status: "pending" as const,
      changes: [{ field: "title" as const, from: "見本の件名", to: "新" }],
    };
    const same = plan({
      incoming: [incoming({ title: "新" })],
      existingPetitions: [published],
      existingCandidates: [pending],
    });
    expect(same.candidateCreates).toEqual([]);
    expect(same.candidateUpdates).toEqual([]);
    expect(same.unchanged).toBe(1);

    const different = plan({
      incoming: [incoming({ title: "もっと新しい" })],
      existingPetitions: [published],
      existingCandidates: [pending],
    });
    expect(different.candidateUpdates).toEqual([
      {
        candidateId: 7,
        changes: [{ field: "title", from: "見本の件名", to: "もっと新しい" }],
      },
    ]);

    const gone = plan({
      incoming: [incoming()],
      existingPetitions: [published],
      existingCandidates: [pending],
    });
    expect(gone.candidateDeletes).toEqual([7]);
  });

  it("「反映しない」とした違いは、もう一度は候補にしない", () => {
    const result = plan({
      incoming: [incoming({ title: "新" })],
      existingPetitions: [existing({ publishStatus: "published" })],
      existingCandidates: [
        {
          id: 8,
          petitionId: 100,
          status: "dismissed",
          changes: [{ field: "title", from: "見本の件名", to: "新" }],
        },
      ],
    });
    expect(result.candidateCreates).toEqual([]);
    expect(result.unchanged).toBe(1);
  });

  it("下書きに戻したものの判断待ちの候補は消し、読んだ内容を直接反映する", () => {
    const result = plan({
      incoming: [incoming({ title: "新" })],
      existingPetitions: [existing()],
      existingCandidates: [
        {
          id: 9,
          petitionId: 100,
          status: "pending",
          changes: [{ field: "title", from: "見本の件名", to: "新" }],
        },
      ],
    });
    expect(result.candidateDeletes).toEqual([9]);
    expect(result.updates).toEqual([
      { petitionId: 100, values: { title: "新" } },
    ]);
  });

  it("このページから取り込んだものがページから消えても消さず、missing に返す", () => {
    const result = plan({
      incoming: [],
      existingPetitions: [
        existing(),
        existing({ id: 101, number: 11, sourceUrl: "https://example.com/x" }),
      ],
    });
    expect(result.missing).toEqual([
      { sessionId: 1, kind: "chinjo", number: 10 },
    ]);
  });

  it("同じ入力でもう一度計画を立てると、何もしない", () => {
    const result = plan({
      incoming: [incoming({ result: "adopted", decidedOn: "2026-07-03" })],
      existingPetitions: [
        existing({ result: "adopted", decidedOn: "2026-07-03" }),
      ],
    });
    expect(result).toEqual({
      creates: [],
      updates: [],
      candidateCreates: [],
      candidateUpdates: [],
      candidateDeletes: [],
      unchanged: 1,
      missing: [],
    });
  });
});
