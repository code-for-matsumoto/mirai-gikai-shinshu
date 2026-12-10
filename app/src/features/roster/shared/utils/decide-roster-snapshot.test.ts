import { describe, expect, it } from "vitest";
import { decideRosterSnapshot } from "./decide-roster-snapshot.ts";

type Summary = Parameters<typeof decideRosterSnapshot>[1][number];

const published = (id: number, hash: string, publishedAt: string): Summary => ({
  id,
  status: "published",
  contentHash: hash,
  publishedAt,
});
const draft = (id: number, hash: string): Summary => ({
  id,
  status: "draft",
  contentHash: hash,
  publishedAt: null,
});
const discarded = (id: number, hash: string): Summary => ({
  id,
  status: "discarded",
  contentHash: hash,
  publishedAt: null,
});

describe("decideRosterSnapshot", () => {
  it("版がなければ、下書きを作る", () => {
    expect(decideRosterSnapshot("a", [])).toEqual({
      action: "create",
      staleDraftId: null,
    });
  });

  it("いま公開している版（いちばん新しく公開したもの）と同じなら、作らない", () => {
    expect(
      decideRosterSnapshot("b", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        published(2, "b", "2026-10-01T00:00:00Z"),
      ])
    ).toEqual({ action: "unchanged", snapshotId: 2, staleDraftId: null });
  });

  it("前に公開していた版と同じでも、いまの版と違えば下書きを作る（元に戻った）", () => {
    expect(
      decideRosterSnapshot("a", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        published(2, "b", "2026-10-01T00:00:00Z"),
      ])
    ).toEqual({ action: "create", staleDraftId: null });
  });

  it("判断待ちの下書きと同じなら、作らない", () => {
    expect(
      decideRosterSnapshot("c", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        draft(3, "c"),
      ])
    ).toEqual({ action: "draft_unchanged", snapshotId: 3, staleDraftId: null });
  });

  it("下書きと違えば、古い下書きを消して作り直す", () => {
    expect(
      decideRosterSnapshot("d", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        draft(3, "c"),
      ])
    ).toEqual({ action: "create", staleDraftId: 3 });
  });

  it("公開している版に戻ったら、古い下書きを消す", () => {
    expect(
      decideRosterSnapshot("a", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        draft(3, "c"),
      ])
    ).toEqual({ action: "unchanged", snapshotId: 1, staleDraftId: 3 });
  });

  it("「公開しない」とした版と同じなら、作らない", () => {
    expect(
      decideRosterSnapshot("e", [
        published(1, "a", "2026-09-01T00:00:00Z"),
        discarded(4, "e"),
      ])
    ).toEqual({
      action: "discarded_before",
      snapshotId: 4,
      staleDraftId: null,
    });
  });
});
