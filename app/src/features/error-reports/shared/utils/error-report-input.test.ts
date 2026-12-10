import { describe, expect, it } from "vitest";
import {
  describeReportFailure,
  REPORT_BODY_REQUIRED_MESSAGE,
  REPORT_BODY_TOO_LONG_MESSAGE,
  readErrorReportInput,
} from "./error-report-input.ts";

const PAGE = "/sessions/2026-11-regular/bills/governor-1";

describe("readErrorReportInput", () => {
  it("本文とパスを整えて返す", () => {
    expect(
      readErrorReportInput({
        pagePath: `${PAGE}?x=1#bill-facts`,
        body: "  金額が違います。\r\n根拠: https://example.com/a  ",
        website: "",
      })
    ).toEqual({
      ok: true,
      value: {
        pagePath: PAGE,
        body: "金額が違います。\n根拠: https://example.com/a",
        honeypotFilled: false,
      },
    });
  });

  it("ハニーポットの欄が埋まっていたら印を付ける", () => {
    const result = readErrorReportInput({
      pagePath: PAGE,
      body: "本文",
      website: "https://spam.example",
    });
    expect(result).toMatchObject({ ok: true, value: { honeypotFilled: true } });
  });

  it("本文が空・空白だけ・長すぎるときは、決まった文の誤りを返す", () => {
    expect(readErrorReportInput({ pagePath: PAGE, body: " \n " })).toEqual({
      ok: false,
      reason: "invalid",
      errors: { body: REPORT_BODY_REQUIRED_MESSAGE },
    });
    expect(readErrorReportInput({ pagePath: PAGE })).toEqual({
      ok: false,
      reason: "invalid",
      errors: { body: REPORT_BODY_REQUIRED_MESSAGE },
    });
    const long = "誤".repeat(2001);
    const result = readErrorReportInput({ pagePath: PAGE, body: long });
    expect(result).toEqual({
      ok: false,
      reason: "invalid",
      errors: { body: REPORT_BODY_TOO_LONG_MESSAGE },
    });
    // 誤りの知らせに、送られた本文を含めない。
    expect(JSON.stringify(result)).not.toContain("誤誤");
  });

  it("2000文字ちょうどは通す", () => {
    expect(
      readErrorReportInput({ pagePath: PAGE, body: "あ".repeat(2000) }).ok
    ).toBe(true);
  });

  it("パスが読めない・JSON がオブジェクトでないときは page_not_found", () => {
    expect(
      readErrorReportInput({ pagePath: "https://evil.example/", body: "x" })
    ).toEqual({ ok: false, reason: "page_not_found" });
    expect(readErrorReportInput(null)).toEqual({
      ok: false,
      reason: "page_not_found",
    });
    expect(readErrorReportInput(["x"])).toEqual({
      ok: false,
      reason: "page_not_found",
    });
  });
});

describe("describeReportFailure", () => {
  it("理由ごとに、読む人向けの文を返す", () => {
    expect(describeReportFailure("busy")).toContain("時間をおいて");
    expect(describeReportFailure("network")).toContain("通信");
    expect(describeReportFailure("page_not_found")).toContain("読み込み直して");
  });
});
