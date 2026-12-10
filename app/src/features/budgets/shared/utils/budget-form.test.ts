import { describe, expect, it } from "vitest";
import {
  budgetCreateFormSchema,
  budgetEditFormSchema,
  formRowCount,
  normalizeAmountText,
} from "./budget-form.ts";

const BASE = {
  fiscalYear: "2026",
  stage: "proposed",
  asOfDate: "2026-02-05",
  totalThousandYen: "1,000",
  previousTotalThousandYen: "",
  note: "",
  sessionId: "",
};

function errorsOf(input: unknown): Record<string, string> {
  const result = budgetEditFormSchema.safeParse(input);
  if (result.success) {
    return {};
  }
  return Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join("."), issue.message])
  );
}

describe("normalizeAmountText", () => {
  it("カンマ・空白を除き、全角の数字を半角にする", () => {
    expect(normalizeAmountText("1,234,567")).toBe("1234567");
    expect(normalizeAmountText("１，２３４")).toBe("1234");
    expect(normalizeAmountText(" 12 345 ")).toBe("12345");
    expect(normalizeAmountText("")).toBeNull();
    expect(normalizeAmountText(undefined)).toBeNull();
  });
});

describe("budgetCreateFormSchema", () => {
  it("年度を西暦の数で読む（全角も）", () => {
    expect(budgetCreateFormSchema.parse({ fiscalYear: "２０２７" })).toEqual({
      fiscalYear: 2027,
    });
  });

  it("範囲の外の年度は受け付けない", () => {
    expect(
      budgetCreateFormSchema.safeParse({ fiscalYear: "2018" }).success
    ).toBe(false);
    expect(
      budgetCreateFormSchema.safeParse({ fiscalYear: "令和8" }).success
    ).toBe(false);
  });
});

describe("budgetEditFormSchema", () => {
  it("空の行は無視し、金額を千円の整数にする", () => {
    const parsed = budgetEditFormSchema.parse({
      ...BASE,
      expenditures: [
        {
          name: "教育費",
          amountThousandYen: "600",
          previousAmountThousandYen: "５００",
        },
        { name: "", amountThousandYen: "", previousAmountThousandYen: "" },
        {
          name: " 民生費 ",
          amountThousandYen: "400",
          previousAmountThousandYen: "",
        },
      ],
      revenues: [
        { name: "", amountThousandYen: "", previousAmountThousandYen: "" },
      ],
      projects: [
        {
          name: "見本の事業",
          kind: "new",
          amountThousandYen: "",
          description: "見本の説明",
        },
        { name: "", kind: "", amountThousandYen: "", description: "" },
      ],
      sources: [
        {
          title: "見本の資料",
          url: "https://example.com/budget.pdf",
          checkedOn: "2026-02-06",
        },
      ],
      billIds: ["3", "3", "5"],
    });
    expect(parsed).toEqual({
      fiscalYear: 2026,
      checklist: [],
      content: {
        stage: "proposed",
        asOfDate: "2026-02-05",
        totalThousandYen: 1000,
        previousTotalThousandYen: null,
        note: null,
        sessionId: null,
        lines: {
          expenditure: [
            {
              name: "教育費",
              amountThousandYen: 600,
              previousAmountThousandYen: 500,
            },
            {
              name: "民生費",
              amountThousandYen: 400,
              previousAmountThousandYen: null,
            },
          ],
          revenue: [],
        },
        projects: [
          {
            name: "見本の事業",
            kind: "new",
            amountThousandYen: null,
            description: "見本の説明",
          },
        ],
        sources: [
          {
            title: "見本の資料",
            url: "https://example.com/budget.pdf",
            checkedOn: "2026-02-06",
          },
        ],
        billIds: [3, 5],
      },
    });
  });

  it("下書きでは、総額と時点が空でも保存できる", () => {
    const parsed = budgetEditFormSchema.parse({
      ...BASE,
      fiscalYear: "",
      asOfDate: "",
      totalThousandYen: "",
    });
    expect(parsed.fiscalYear).toBeNull();
    expect(parsed.content.totalThousandYen).toBeNull();
    expect(parsed.content.asOfDate).toBeNull();
  });

  it("金額が数字でなければ、欄ごとの誤りにする", () => {
    expect(
      errorsOf({
        ...BASE,
        totalThousandYen: "1兆円",
        expenditures: [
          {
            name: "教育費",
            amountThousandYen: "12.5",
            previousAmountThousandYen: "-1",
          },
        ],
      })
    ).toEqual({
      totalThousandYen:
        "金額は、千円の単位の数字で入れてください（例: 1,234,567）",
      "expenditures.0.amountThousandYen":
        "金額は、千円の単位の数字で入れてください（例: 1,234,567）",
      "expenditures.0.previousAmountThousandYen":
        "金額は、千円の単位の数字で入れてください（例: 1,234,567）",
    });
  });

  it("けたが多すぎる金額は受け付けない", () => {
    expect(errorsOf({ ...BASE, totalThousandYen: "100000000001" })).toEqual({
      totalThousandYen: "金額のけたが多すぎます。千円の単位か確かめてください",
    });
  });

  it("行の欄が足りなければ、その欄の誤りにする", () => {
    expect(
      errorsOf({
        ...BASE,
        revenues: [
          {
            name: "県税",
            amountThousandYen: "",
            previousAmountThousandYen: "",
          },
          { name: "", amountThousandYen: "10", previousAmountThousandYen: "" },
          {
            name: "県税",
            amountThousandYen: "5",
            previousAmountThousandYen: "",
          },
        ],
        projects: [
          { name: "見本", kind: "", amountThousandYen: "", description: "" },
        ],
        sources: [{ title: "見本", url: "http://example.com", checkedOn: "" }],
      })
    ).toEqual({
      "revenues.0.amountThousandYen": "金額を入れてください",
      "revenues.1.name": "名前を入れてください",
      "revenues.2.name": "「県税」が2回入っています",
      "projects.0.kind": "区分を選んでください",
      "projects.0.description":
        "ひとことの説明を、自分のことばで入れてください",
      "sources.0.url": "URL を https:// から入れてください",
      "sources.0.checkedOn": "確かめた日を入れてください",
    });
  });

  it("時点の区分は、決まった値だけ", () => {
    expect(errorsOf({ ...BASE, stage: "final" })).toEqual({
      stage: "いつの時点の数字かを選んでください",
    });
  });
});

describe("formRowCount", () => {
  const options = { minimum: 16, extra: 3, max: 30 };

  it("入っている行のあとに、空の行を出す", () => {
    expect(formRowCount(0, options)).toBe(16);
    expect(formRowCount(15, options)).toBe(18);
  });

  it("上限を超えない", () => {
    expect(formRowCount(29, options)).toBe(30);
    expect(formRowCount(30, options)).toBe(30);
  });
});
