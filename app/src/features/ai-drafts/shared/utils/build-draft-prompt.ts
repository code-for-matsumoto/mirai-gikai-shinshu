import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type {
  BillDeliberationStep,
  BillKind,
  BillNumberSeries,
  BillResult,
  BillSubmitter,
} from "#src/features/bills/shared/types/bill-values.ts";
import {
  BILL_DELIBERATION_STEP_LABELS,
  BILL_KIND_LABELS,
  BILL_NUMBER_SERIES_LABELS,
  BILL_RESULT_LABELS,
  BILL_SUBMITTER_LABELS,
} from "#src/features/bills/shared/utils/bill-labels.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { EXPLANATION_DRAFT_INSTRUCTIONS } from "../data/explanation-draft-prompt.ts";
import type { AiDraftSource } from "../types/ai-draft-values.ts";

/*
 * 下書きを作らせるときの、呼び出しごとの本文（議案の情報と出典）を組み立てる。
 * 指示（system）は shared/data/explanation-draft-prompt.ts に置く。
 */

/** プロンプトに入れる議案の事実（DB の議案・会期・審議の経過から）。 */
export type DraftBillInput = {
  bill: {
    numberSeries: BillNumberSeries;
    number: number;
    title: string;
    kind: BillKind;
    submitter: BillSubmitter;
    submittingCommittee: string | null;
    introducedOn: string | null;
    decidedOn: string | null;
    result: BillResult | null;
    sourceUrl: string;
  };
  session: {
    kind: AssemblySessionKind;
    year: number;
    month: number;
    openedOn: string | null;
    closedOn: string | null;
  };
  steps: {
    step: BillDeliberationStep;
    occurredOn: string;
    committeeName: string | null;
    result: BillResult | null;
  }[];
};

/** 出典1件（名前などと、管理者が貼った本文）。 */
export type DraftSourceInput = { source: AiDraftSource; text: string };

export type DraftPrompt = {
  /** 指示（system）。呼び出しごとに変えない。 */
  instructions: string;
  /** 議案の情報と出典。 */
  prompt: string;
};

function dateLabel(isoDate: string): string {
  return `${formatJapaneseDate(isoDate)}（${isoDate}）`;
}

/**
 * 議案の事実を、出典0の文にする。出典との対応の抜き出しを確かめるときにも、
 * この文の中を探す（check-draft-output.ts）。
 */
export function formatDraftBillFacts(input: DraftBillInput): string {
  const { bill, session, steps } = input;
  const lines = [
    `会期: ${formatAssemblySessionName(session)}`,
    `番号: ${formatBillNumber({ series: bill.numberSeries, number: bill.number })}（${BILL_NUMBER_SERIES_LABELS[bill.numberSeries]}）`,
    `件名: ${bill.title}`,
    `種類: ${BILL_KIND_LABELS[bill.kind]}`,
    `提出者: ${BILL_SUBMITTER_LABELS[bill.submitter]}${bill.submittingCommittee ? `（${bill.submittingCommittee}）` : ""}`,
  ];
  if (session.openedOn) {
    lines.push(`会期の初日: ${dateLabel(session.openedOn)}`);
  }
  if (session.closedOn) {
    lines.push(`会期の最終日: ${dateLabel(session.closedOn)}`);
  }
  if (bill.introducedOn) {
    lines.push(`上程された日: ${dateLabel(bill.introducedOn)}`);
  }
  if (bill.result && bill.decidedOn) {
    lines.push(
      `議決: ${dateLabel(bill.decidedOn)}に「${BILL_RESULT_LABELS[bill.result]}」`
    );
  } else {
    lines.push(
      "議決: まだ結果は出ていない（審議中、または結果を記録していない）"
    );
  }
  if (steps.length > 0) {
    lines.push("審議の経過:");
    for (const step of steps) {
      const parts = [
        `- ${dateLabel(step.occurredOn)} ${BILL_DELIBERATION_STEP_LABELS[step.step]}`,
      ];
      if (step.committeeName) {
        parts.push(`（${step.committeeName}）`);
      }
      if (step.result) {
        parts.push(`「${BILL_RESULT_LABELS[step.result]}」`);
      }
      lines.push(parts.join(""));
    }
  }
  lines.push(`県議会のページ: ${bill.sourceUrl}`);
  return lines.join("\n");
}

/** 属性の値に入れられるように、かぎかっこと改行を外す。 */
function attribute(value: string): string {
  return value.replace(/["\r\n]/g, " ").trim();
}

/**
 * 呼び出しの本文を組み立てる。出典には1から番号を振る（議案の情報は0）。
 * 出典の本文は、管理者が貼ったまま入れる（改行の形だけそろえる）。
 */
export function buildExplanationDraftPrompt(
  bill: DraftBillInput,
  sources: DraftSourceInput[]
): DraftPrompt {
  const blocks = [
    "次の議案について、「ふつう」と「くわしく」の2つの解説の下書きを書いてください。",
    "",
    `<出典 番号="0" 名前="議案の情報（このサイトの記録）">`,
    formatDraftBillFacts(bill),
    "</出典>",
  ];
  sources.forEach(({ source, text }, index) => {
    blocks.push(
      "",
      `<出典 番号="${index + 1}" 名前="${attribute(source.title)}" 出した者="${attribute(source.publisher)}" 確かめた日="${source.checkedOn}">`,
      normalizeSourceText(text),
      "</出典>"
    );
  });
  return {
    instructions: EXPLANATION_DRAFT_INSTRUCTIONS,
    prompt: blocks.join("\n"),
  };
}

/** 改行を LF にそろえ、前後の空白を外す。 */
export function normalizeSourceText(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}
