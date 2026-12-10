import { describe, expect, it } from "vitest";
import {
  billEditFormSchema,
  deliberationStepsFormSchema,
  toBillEditValues,
} from "./bill-edit-form.ts";

const VALID = {
  title: "  長野県税条例の一部を改正する条例案 ",
  kind: "ordinance",
  submittingCommittee: "",
  introducedOn: "2026-11-26",
  decidedOn: "",
  result: "",
  sourceUrl: "https://www.pref.nagano.lg.jp/gikai/example.html",
};

function issuesOf(schema: typeof billEditFormSchema, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) {
    throw new Error("通ってしまった");
  }
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join("."), issue.message])
  );
}

describe("billEditFormSchema", () => {
  it("フォームの文字列を、空欄は null にして受け付ける", () => {
    expect(billEditFormSchema.parse(VALID)).toEqual({
      title: "長野県税条例の一部を改正する条例案",
      kind: "ordinance",
      submittingCommittee: null,
      introducedOn: "2026-11-26",
      decidedOn: null,
      result: null,
      sourceUrl: "https://www.pref.nagano.lg.jp/gikai/example.html",
    });
  });

  it("議決日と結果は、両方入れるか両方空にする", () => {
    expect(
      issuesOf(billEditFormSchema, { ...VALID, decidedOn: "2026-12-11" })
    ).toEqual({ result: "議決日を入れたときは、結果も選んでください" });
    expect(
      issuesOf(billEditFormSchema, { ...VALID, result: "passed_as_is" })
    ).toEqual({ decidedOn: "結果を選んだときは、議決日も入れてください" });
    expect(
      billEditFormSchema.parse({
        ...VALID,
        decidedOn: "2026-12-11",
        result: "passed_as_is",
      })
    ).toMatchObject({ decidedOn: "2026-12-11", result: "passed_as_is" });
  });

  it("議決日が上程日より前なら弾く", () => {
    expect(
      issuesOf(billEditFormSchema, {
        ...VALID,
        decidedOn: "2026-11-01",
        result: "passed",
      })
    ).toEqual({
      decidedOn: "議決日は上程日と同じか、それより後にしてください",
    });
  });

  it("空の件名、暦にない日付、知らない種類、https でない URL を弾く", () => {
    const issues = issuesOf(billEditFormSchema, {
      ...VALID,
      title: "   ",
      kind: "secret",
      introducedOn: "2026-02-30",
      sourceUrl: "http://example.com/",
    });
    expect(Object.keys(issues).sort()).toEqual([
      "introducedOn",
      "kind",
      "sourceUrl",
      "title",
    ]);
    expect(issues.title).toBe("件名を入れてください");
  });
});

describe("toBillEditValues", () => {
  const input = billEditFormSchema.parse({
    ...VALID,
    kind: "case",
    submittingCommittee: "総務企画警察委員会",
  });

  it("種類を変えたら、手で直した印を立てる", () => {
    expect(
      toBillEditValues(
        { numberSeries: "governor", kind: "ordinance", kindSetManually: false },
        input
      ).kindSetManually
    ).toBe(true);
  });

  it("種類を変えなければ印は立てず、立っている印は外さない", () => {
    expect(
      toBillEditValues(
        { numberSeries: "governor", kind: "case", kindSetManually: false },
        input
      ).kindSetManually
    ).toBe(false);
    expect(
      toBillEditValues(
        { numberSeries: "governor", kind: "case", kindSetManually: true },
        input
      ).kindSetManually
    ).toBe(true);
  });

  it("提出した委員会は、委員会提出議案のときだけ入れる", () => {
    expect(
      toBillEditValues(
        { numberSeries: "governor", kind: "case", kindSetManually: false },
        input
      ).submittingCommittee
    ).toBeNull();
    expect(
      toBillEditValues(
        { numberSeries: "committee", kind: "case", kindSetManually: false },
        input
      ).submittingCommittee
    ).toBe("総務企画警察委員会");
  });
});

describe("deliberationStepsFormSchema", () => {
  it("空の行を除き、決まりに合う行を返す", () => {
    expect(
      deliberationStepsFormSchema.parse({
        steps: [
          { step: "introduced", occurredOn: "2026-11-26" },
          {
            step: "referred",
            occurredOn: "2026-11-30",
            committeeName: "総務企画警察委員会",
            result: "",
          },
          { step: "", occurredOn: "", committeeName: "", result: "" },
          { step: "decided", occurredOn: "2026-12-11", result: "passed_as_is" },
        ],
      })
    ).toEqual({
      steps: [
        {
          step: "introduced",
          occurredOn: "2026-11-26",
          committeeName: null,
          result: null,
        },
        {
          step: "referred",
          occurredOn: "2026-11-30",
          committeeName: "総務企画警察委員会",
          result: null,
        },
        {
          step: "decided",
          occurredOn: "2026-12-11",
          committeeName: null,
          result: "passed_as_is",
        },
      ],
    });
  });

  it("行がなければ、空の経過にする（全部消す）", () => {
    expect(deliberationStepsFormSchema.parse({})).toEqual({ steps: [] });
  });

  it("段階ごとの決まりに反する欄を、その行のエラーにする", () => {
    const result = deliberationStepsFormSchema.safeParse({
      steps: [
        { step: "referred", occurredOn: "2026-11-30" },
        {
          step: "introduced",
          occurredOn: "",
          committeeName: "農政林務委員会",
          result: "passed",
        },
        { step: "", occurredOn: "2026-12-01" },
      ],
    });
    expect(result.success).toBe(false);
    const issues = result.success
      ? {}
      : Object.fromEntries(
          result.error.issues.map((issue) => [
            issue.path.join("."),
            issue.message,
          ])
        );
    expect(issues).toEqual({
      "steps.0.committeeName": "委員会の名前を入れてください",
      "steps.1.occurredOn": "日付を入れてください",
      "steps.1.committeeName":
        "委員会の名前は、委員会付託と委員会採決のときだけ入れます",
      "steps.1.result": "結果は、委員会採決と本会議採決のときだけ選びます",
      "steps.2.step": "段階を選んでください",
    });
  });
});
