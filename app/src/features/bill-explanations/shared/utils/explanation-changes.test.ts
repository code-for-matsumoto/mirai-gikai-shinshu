import { describe, expect, it } from "vitest";
import {
  type ExplanationVersions,
  hasUnpublishedChanges,
} from "./explanation-changes.ts";

const source = {
  title: "議案",
  publisher: "長野県議会事務局",
  url: "https://example.com/a.pdf",
  pageUrl: null,
  checkedOn: "2026-12-01",
};

const published: ExplanationVersions = {
  publishStatus: "published",
  headline: "見出し",
  summary: "要約",
  body: "本文",
  origin: "human",
  sources: [source],
  publishedHeadline: "見出し",
  publishedSummary: "要約",
  publishedBody: "本文",
  publishedOrigin: "human",
  publishedSources: [source],
};

describe("hasUnpublishedChanges", () => {
  it("書きかけの版と公開した版が同じなら false", () => {
    expect(hasUnpublishedChanges(published)).toBe(false);
  });

  it("どれか1つでも違えば true", () => {
    expect(hasUnpublishedChanges({ ...published, body: "直した本文" })).toBe(
      true
    );
    expect(hasUnpublishedChanges({ ...published, origin: "ai_draft" })).toBe(
      true
    );
    expect(
      hasUnpublishedChanges({
        ...published,
        sources: [{ ...source, checkedOn: "2026-12-02" }],
      })
    ).toBe(true);
  });

  it("公開していなければ false", () => {
    expect(
      hasUnpublishedChanges({
        ...published,
        publishStatus: "draft",
        publishedHeadline: null,
        publishedSummary: null,
        publishedBody: null,
        publishedOrigin: null,
        publishedSources: null,
      })
    ).toBe(false);
  });
});
