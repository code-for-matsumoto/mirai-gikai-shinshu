import { describe, expect, it } from "vitest";
import {
  petitionEditFormSchema,
  petitionListQuerySchema,
  petitionPublishFormSchema,
  petitionSinglePublishFormSchema,
  toPetitionEditValues,
  toPetitionListQuery,
} from "./petition-admin-forms.ts";

const ALL_CHECKED = ["1", "3", "5", "6"];

describe("petitionListQuerySchema", () => {
  it("読めない値は絞らない", () => {
    const query = petitionListQuerySchema.parse({
      session: "3",
      status: "x",
      kind: "chinjo",
    });
    expect(query).toEqual({ session: 3, status: undefined, kind: "chinjo" });
    expect(toPetitionListQuery(query)).toEqual({
      session: "3",
      kind: "chinjo",
    });
  });
});

describe("petitionEditFormSchema", () => {
  const base = {
    title: " 見本の件名 ",
    committeeName: "",
    result: "",
    decidedOn: "",
    sourceUrl: "https://www.pref.nagano.lg.jp/gikai/seig.html",
  };

  it("空欄を null にする", () => {
    expect(petitionEditFormSchema.parse(base)).toEqual({
      title: "見本の件名",
      committeeName: null,
      result: null,
      decidedOn: null,
      sourceUrl: base.sourceUrl,
    });
  });

  it("結果だけ（決まった日なし）は通し、決まった日だけは通さない", () => {
    expect(
      petitionEditFormSchema.safeParse({ ...base, result: "withdrawn" }).success
    ).toBe(true);
    const onlyDate = petitionEditFormSchema.safeParse({
      ...base,
      decidedOn: "2026-12-11",
    });
    expect(onlyDate.success).toBe(false);
    expect(onlyDate.error?.issues[0]?.path).toEqual(["result"]);
  });

  it("知らない結果・暦にない日付・http の出典は通さない", () => {
    for (const input of [
      { ...base, result: "passed" },
      { ...base, result: "adopted", decidedOn: "2026-02-30" },
      { ...base, sourceUrl: "http://example.com" },
      { ...base, title: "  " },
    ]) {
      expect(petitionEditFormSchema.safeParse(input).success).toBe(false);
    }
  });
});

describe("toPetitionEditValues", () => {
  const input = {
    title: "（個人名を省略）の件名",
    committeeName: null,
    result: null,
    decidedOn: null,
    sourceUrl: "https://example.com",
  };

  it("件名を変えたら、手で直した印を立てる", () => {
    expect(
      toPetitionEditValues(
        { title: "元の件名", titleSetManually: false },
        input
      ).titleSetManually
    ).toBe(true);
  });

  it("件名を変えなければ印を立てず、立っている印は外さない", () => {
    expect(
      toPetitionEditValues(
        { title: input.title, titleSetManually: false },
        input
      ).titleSetManually
    ).toBe(false);
    expect(
      toPetitionEditValues(
        { title: input.title, titleSetManually: true },
        input
      ).titleSetManually
    ).toBe(true);
  });
});

describe("petitionPublishFormSchema", () => {
  it("選んだものを、確かめる項目のすべてにチェックしたときだけ通す", () => {
    expect(
      petitionPublishFormSchema.parse({
        op: "selected",
        ids: ["2", "1", "2"],
        checklist: ALL_CHECKED,
      })
    ).toEqual({ scope: "ids", ids: [2, 1] });
    const missing = petitionPublishFormSchema.safeParse({
      op: "selected",
      ids: ["1"],
      checklist: ["1", "3", "5"],
    });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.path).toEqual(["checklist"]);
  });

  it("会期の下書きを全部公開するときは、会期が要る", () => {
    expect(
      petitionPublishFormSchema.parse({
        op: "session_drafts",
        sessionId: "4",
        checklist: ALL_CHECKED,
      })
    ).toEqual({ scope: "session", sessionId: 4 });
    expect(
      petitionPublishFormSchema.safeParse({
        op: "session_drafts",
        sessionId: "",
        checklist: ALL_CHECKED,
      }).success
    ).toBe(false);
  });

  it("選んでいないときは、選んでくださいの誤りだけを出す", () => {
    const result = petitionPublishFormSchema.safeParse({ op: "selected" });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["ids"]]);
  });
});

describe("petitionSinglePublishFormSchema", () => {
  it("項目 6（私人の名前）を含む、すべての項目の印が要る", () => {
    expect(
      petitionSinglePublishFormSchema.safeParse({ checklist: ALL_CHECKED })
        .success
    ).toBe(true);
    expect(
      petitionSinglePublishFormSchema.safeParse({ checklist: ["1", "3", "5"] })
        .success
    ).toBe(false);
  });
});
