import { z } from "zod";
import { INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES } from "#src/features/bill-interviews/shared/types/interview-report-values.ts";

/**
 * 管理画面の操作のあとに見せる知らせ。action は、知らせの種類と件数を URL の
 * クエリに入れて、元の画面に移す（JavaScript が動かないまま送ったときも同じ）。
 * 画面は、クエリから知らせの文を作って見せる。
 */
export const ADMIN_NOTICE_KINDS = [
  "published",
  "unpublished",
  "bill_saved",
  "steps_saved",
  "applied",
  "dismissed",
  "restored",
  "restored_forgotten",
  "import_started",
  "import_running",
  "session_saved",
  "roster_published",
  "roster_discarded",
  "not_found",
  "explanation_saved",
  "explanation_published",
  "explanation_updated",
  "explanation_unpublished",
  "explanation_stale",
  // AI の下書き（解説の画面）
  "ai_draft_started",
  "ai_draft_running",
  "ai_draft_unavailable",
  "ai_draft_start_failed",
  "ai_draft_imported",
  "ai_draft_stale",
  // AI の下書きのまとめての作成（/admin/ai-drafts/batch・/admin/ai-drafts/batches/[id]）
  "ai_draft_batch_started",
  "ai_draft_batch_running",
  "ai_draft_batch_invalid",
  "ai_draft_batch_start_failed",
  "ai_draft_batch_stop_requested",
  "ai_draft_batch_not_running",
  "preview_created",
  "preview_deleted",
  "correction_added",
  // 誤りの報告の画面（/admin/error-reports）
  "error_report_resolved",
  "error_report_reopened",
  "error_report_note_saved",
  // AI チャットの会話の画面（/admin/chats）
  "chat_conversation_deleted",
  // AI インタビューの画面（/admin/interviews）
  "interview_created",
  "interview_saved",
  "interview_opened",
  "interview_closed",
  "interview_open_blocked",
  "interview_intake_stopped",
  "interview_intake_resumed",
  "interview_response_included",
  "interview_response_excluded",
  "interview_response_deleted",
  "interview_ai_check_done",
  "interview_ai_check_failed",
  // AI インタビューのレポートの画面（/admin/interviews/[id]/report）
  "interview_report_started",
  "interview_report_running",
  "interview_report_no_material",
  "interview_report_too_large",
  "interview_report_saved",
  "interview_report_stale",
  "interview_report_copied",
  "interview_report_too_few_responses",
  "interview_report_published",
  "interview_report_updated",
  "interview_report_unpublished",
  // テーマと注目の議案
  "theme_created",
  "theme_saved",
  "theme_deleted",
  "bill_themes_saved",
  "featured",
  "unfeatured",
  // 管理者の画面（/admin/users）
  "admin_created",
  "admin_suspended",
  "admin_resumed",
  "admin_two_factor_reset",
  "admin_password_reset",
  "suspend_refused",
  "already_done",
  // アカウントの画面（/admin/account）
  "must_change_password",
  "must_enable_two_factor",
  "password_changed",
  "two_factor_disabled",
  "two_factor_setup_cancelled",
  // 請願・陳情の画面（/admin/petitions）
  "petitions_published",
  "petition_unpublished",
  "petition_saved",
  "petition_applied",
  "petition_dismissed",
  // 発言通告の画面（/admin/question-notices）
  "question_notices_published",
  "question_notices_unpublished",
  "question_notices_discarded",
  "question_notices_pending",
  "speaker_linked",
  // 当初予算の画面（/admin/budgets）
  "budget_created",
  "budget_saved",
  "budget_published",
  "budget_updated",
  "budget_unpublished",
  "budget_publish_blocked",
  // 質問の要約の画面（/admin/question-summaries）
  "question_summary_saved",
  "question_summary_published",
  "question_summary_updated",
  "question_summary_unpublished",
  "question_summary_stale",
  "question_summary_incomplete",
  "question_summary_ai_started",
  "question_summary_ai_running",
  "question_summary_ai_imported",
  "question_summary_ai_stale",
] as const;
export type AdminNoticeKind = (typeof ADMIN_NOTICE_KINDS)[number];

export type AdminNotice = {
  kind: AdminNoticeKind;
  count?: number;
  stale?: number;
  invalid?: number;
  skipped?: number;
};

/** 知らせを、URL のクエリ（文字列の組）にする。0件の数は入れない。 */
export function toNoticeQuery(notice: AdminNotice): Record<string, string> {
  const query: Record<string, string> = { notice: notice.kind };
  for (const key of ["count", "stale", "invalid", "skipped"] as const) {
    const value = notice[key];
    if (value !== undefined && (key === "count" || value > 0)) {
      query[key] = String(value);
    }
  }
  return query;
}

const countSchema = z.coerce.number().int().min(0).max(100_000).optional();

const noticeQuerySchema = z.object({
  notice: z.enum(ADMIN_NOTICE_KINDS),
  count: countSchema,
  stale: countSchema,
  invalid: countSchema,
  skipped: countSchema,
});

export type NoticeMessage = {
  /** success は操作が済んだ知らせ、caution は一部できなかったなどの注意。 */
  tone: "success" | "caution";
  lines: string[];
};

/** URL のクエリから、知らせの文を作る。知らせがない・読めないときは null。 */
export function describeNotice(
  query: Record<string, string | string[] | undefined>
): NoticeMessage | null {
  const single = Object.fromEntries(
    Object.entries(query).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.at(-1) : value,
    ])
  );
  const parsed = noticeQuerySchema.safeParse(single);
  if (!parsed.success) {
    return null;
  }
  const {
    notice,
    count = 0,
    stale = 0,
    invalid = 0,
    skipped = 0,
  } = parsed.data;
  switch (notice) {
    case "published":
      return count === 0
        ? { tone: "caution", lines: ["公開する下書きはありませんでした。"] }
        : {
            tone: "success",
            lines: [`${count}件の議案を公開しました。`],
          };
    case "unpublished":
      return {
        tone: "success",
        lines: ["議案を非公開（下書き）にしました。公開ページから外れます。"],
      };
    case "bill_saved":
      return { tone: "success", lines: ["議案を保存しました。"] };
    case "steps_saved":
      return { tone: "success", lines: ["審議の経過を保存しました。"] };
    case "session_saved":
      return { tone: "success", lines: ["会期を保存しました。"] };
    case "applied": {
      const lines = [
        count === 0
          ? "反映した変更はありません。"
          : `${count}件の変更を反映しました。`,
      ];
      if (stale > 0) {
        lines.push(
          `${stale}件は、議案のいまの値が候補の「変更前」と違うため反映しませんでした（先に手で直されています）。候補の一覧で確かめてください。`
        );
      }
      if (invalid > 0) {
        lines.push(
          `${invalid}件は、反映すると議決日と結果がそろわないなど、議案の決まりに反するため反映しませんでした。議案の画面で直してください。`
        );
      }
      if (skipped > 0) {
        lines.push(`${skipped}件は、すでに判断済みでした。`);
      }
      return {
        tone: stale > 0 || invalid > 0 || count === 0 ? "caution" : "success",
        lines,
      };
    }
    case "dismissed":
      return {
        tone: "success",
        lines: [
          `${count}件の候補を「反映しない」にしました。同じ違いは、次の取り込みから候補に出ません。`,
          "取り消すときは、「変更の候補」の画面の下にある「反映しないとした候補」から戻せます。",
        ],
      };
    case "restored":
      return {
        tone: "success",
        lines: ["「反映しない」を取り消し、判断待ちに戻しました。"],
      };
    case "restored_forgotten":
      return {
        tone: "success",
        lines: [
          "「反映しない」を取り消しました。この議案には新しい候補が出ているので、取り消した記録は判断待ちに戻さずに消しました。",
        ],
      };
    case "roster_published":
      return {
        tone: "success",
        lines: [
          "名簿を公開しました。公開ページの会派・議員・委員会が、この版に変わります。",
        ],
      };
    case "roster_discarded":
      return {
        tone: "success",
        lines: [
          "この名簿の版を「公開しない」にしました。同じ内容の名簿は、次の取り込みから下書きになりません。",
        ],
      };
    case "not_found":
      return {
        tone: "caution",
        lines: [
          "対象が見つかりませんでした。ほかの人が先に操作したかもしれません。",
        ],
      };
    case "import_started":
      return {
        tone: "success",
        lines: [
          "取り込みを始めました。ページの間をあけて読むので、数分かかります。",
        ],
      };
    case "explanation_saved":
      return {
        tone: "success",
        lines: [
          "解説を保存しました。公開ページに出すには、プレビューで確かめてから「公開」の操作をしてください。",
        ],
      };
    case "explanation_published":
      return {
        tone: "success",
        lines: ["解説を公開しました。"],
      };
    case "explanation_updated":
      return {
        tone: "success",
        lines: ["公開中の解説を、保存した内容に更新しました。"],
      };
    case "explanation_unpublished":
      return {
        tone: "success",
        lines: ["解説を非公開（下書き）にしました。公開ページから外れます。"],
      };
    case "explanation_stale":
      return {
        tone: "caution",
        lines: [
          "公開しませんでした。確かめているあいだに、解説が保存し直されています。新しい内容を確かめてから、もう一度公開してください。",
        ],
      };
    case "ai_draft_started":
      return {
        tone: "success",
        lines: [
          "AI に下書きを作らせ始めました。数分かかります。しばらくしてから、この画面を読み込み直してください。",
          "できた下書きは、この画面の「AI の下書き」に出ます。解説には、取り込むまで入りません。",
        ],
      };
    case "ai_draft_running":
      return {
        tone: "caution",
        lines: [
          "この議案の下書きを作っているところのため、起動しませんでした。終わってから、もう一度押してください。",
        ],
      };
    case "ai_draft_unavailable":
      return {
        tone: "caution",
        lines: [
          "AI の下書きを作るための設定（キー）がないため、起動しませんでした。",
        ],
      };
    case "ai_draft_start_failed":
      return {
        tone: "caution",
        lines: [
          "下書きを作る処理を起動できませんでした。しばらくしてから、もう一度押してください。",
        ],
      };
    case "ai_draft_imported":
      return {
        tone: "success",
        lines: [
          "AI の下書きを解説に取り込みました。出典と照らし合わせて直してから、公開の操作をしてください。公開ページはまだ変わりません。",
        ],
      };
    case "ai_draft_stale":
      return {
        tone: "caution",
        lines: [
          "取り込みませんでした。見ているあいだに、解説が保存し直されています。画面を読み込み直して、いまの解説を確かめてから、もう一度取り込んでください。",
        ],
      };
    case "preview_created":
      return {
        tone: "success",
        lines: [
          "プレビューの URL を作りました。前の URL があれば、使えなくなりました。",
        ],
      };
    case "preview_deleted":
      return {
        tone: "success",
        lines: ["プレビューの URL を消しました。もう見られません。"],
      };
    case "correction_added":
      return {
        tone: "success",
        lines: [
          "訂正の記録を足しました。議案のページと、訂正の履歴のページに出ます。",
        ],
      };
    case "petitions_published":
      return count === 0
        ? { tone: "caution", lines: ["公開する下書きはありませんでした。"] }
        : {
            tone: "success",
            lines: [`${count}件の請願・陳情を公開しました。`],
          };
    case "petition_unpublished":
      return {
        tone: "success",
        lines: [
          "請願・陳情を非公開（下書き）にしました。公開ページから外れます。",
        ],
      };
    case "petition_saved":
      return { tone: "success", lines: ["請願・陳情を保存しました。"] };
    case "petition_applied": {
      const lines = [
        count === 0
          ? "反映した変更はありません。"
          : `${count}件の変更を反映しました。`,
      ];
      if (stale > 0) {
        lines.push(
          `${stale}件は、いまの値が候補の「変更前」と違うため反映しませんでした（先に手で直されています）。請願・陳情の画面で確かめてください。`
        );
      }
      if (invalid > 0) {
        lines.push(
          `${invalid}件は、反映すると結果のないものに決まった日が入るなど、決まりに反するため反映しませんでした。請願・陳情の画面で直してください。`
        );
      }
      if (skipped > 0) {
        lines.push(`${skipped}件は、すでに判断済みでした。`);
      }
      return {
        tone: stale > 0 || invalid > 0 || count === 0 ? "caution" : "success",
        lines,
      };
    }
    case "petition_dismissed":
      return {
        tone: "success",
        lines: [
          `${count}件の候補を「反映しない」にしました。同じ違いは、次の取り込みから候補に出ません。`,
        ],
      };
    case "question_notices_published":
      return {
        tone: "success",
        lines: [
          "発言通告を公開しました。会期の発言通告のページと、議員のページが、この版に変わります。",
        ],
      };
    case "question_notices_unpublished":
      return {
        tone: "success",
        lines: [
          "発言通告を非公開にしました。公開ページから外れます。県議会のページが変わらなくても、次の取り込みで同じ内容の下書きができます。",
        ],
      };
    case "question_notices_discarded":
      return {
        tone: "success",
        lines: [
          "この発言通告の版を「公開しない」にしました。同じ内容は、次の取り込みから下書きになりません。",
        ],
      };
    case "question_notices_pending":
      return {
        tone: "caution",
        lines: [
          "名簿とつながらない発言者が残っているため、公開しませんでした。議員を選ぶか、「結びつけない」を選んでください。",
        ],
      };
    case "question_summary_saved":
      return {
        tone: "success",
        lines: [
          "要約を保存しました。公開ページに出すには、会議録と照らし合わせてから「公開」の操作をしてください。",
        ],
      };
    case "question_summary_published":
      return {
        tone: "success",
        lines: [
          "要約を公開しました。会期の発言通告のページと、議員のページに出ます。",
        ],
      };
    case "question_summary_updated":
      return {
        tone: "success",
        lines: ["公開中の要約を、保存した内容に更新しました。"],
      };
    case "question_summary_unpublished":
      return {
        tone: "success",
        lines: ["要約を非公開（下書き）にしました。公開ページから外れます。"],
      };
    case "question_summary_stale":
      return {
        tone: "caution",
        lines: [
          "公開しませんでした。確かめているあいだに、要約が保存し直されています。新しい内容を確かめてから、もう一度公開してください。",
        ],
      };
    case "question_summary_incomplete":
      return {
        tone: "caution",
        lines: [
          "公開しませんでした。項目と会議録の出典を入れて保存してから、公開してください。",
        ],
      };
    case "question_summary_ai_started":
      return {
        tone: "success",
        lines: [
          "AI に要約の下書きを作らせ始めました。数分かかります。しばらくしてから、この画面を読み込み直してください。",
          "できた下書きは、この画面の「AI の下書き」に出ます。要約には、取り込むまで入りません。",
        ],
      };
    case "question_summary_ai_running":
      return {
        tone: "caution",
        lines: [
          "この要約の下書きを作っているところのため、起動しませんでした。終わってから、もう一度押してください。",
        ],
      };
    case "question_summary_ai_imported":
      return {
        tone: "success",
        lines: [
          "AI の下書きを要約に取り込みました。会議録と照らし合わせて直してから、公開の操作をしてください。公開ページはまだ変わりません。",
        ],
      };
    case "ai_draft_batch_started":
      return {
        tone: "success",
        lines: [
          `${count}件の議案の下書きを、AI に作らせ始めました。1件ずつ順に作るので、1件あたり数分かかります。この画面を読み込み直すと、進みぐあいが分かります。`,
          "できた下書きは、議案ごとの解説の画面の「AI の下書き」に出ます。解説には、取り込むまで入りません。",
        ],
      };
    case "ai_draft_batch_running":
      return {
        tone: "caution",
        lines: [
          "この会期の下書きをまとめて作っているところのため、起動しませんでした。終わってから、もう一度押してください。",
        ],
      };
    case "ai_draft_batch_invalid":
      return {
        tone: "caution",
        lines: [
          "起動しませんでした。選んだ議案に、この会期にないものがあります。画面を読み込み直して、選び直してください。",
        ],
      };
    case "ai_draft_batch_start_failed":
      return {
        tone: "caution",
        lines: [
          "まとめて作る処理を起動できませんでした。しばらくしてから、もう一度押してください。",
        ],
      };
    case "ai_draft_batch_stop_requested":
      return {
        tone: "success",
        lines: [
          "止めるようにしました。いま作っている議案が終わったところで止まり、残りの議案は作りません。",
        ],
      };
    case "ai_draft_batch_not_running":
      return {
        tone: "caution",
        lines: ["このまとめての作成は、もう終わっています。"],
      };
    case "question_summary_ai_stale":
      return {
        tone: "caution",
        lines: [
          "取り込みませんでした。見ているあいだに、要約が保存し直されています。画面を読み込み直して、いまの要約を確かめてから、もう一度取り込んでください。",
        ],
      };
    case "speaker_linked":
      return count === 0
        ? {
            tone: "caution",
            lines: [
              "結びつけを変えられませんでした。下書きが作り直されたか、公開されたかもしれません。",
            ],
          }
        : { tone: "success", lines: ["発言者の結びつけを保存しました。"] };
    case "budget_created":
      return {
        tone: "success",
        lines: [
          "当初予算の下書きを作りました。県の資料を見ながら数字を入れて、保存してください。",
        ],
      };
    case "budget_saved":
      return {
        tone: "success",
        lines: [
          "当初予算を保存しました（下書き）。公開ページに出すには、数字を出典と照らし合わせてから「公開する」を押してください。",
        ],
      };
    case "budget_published":
      return {
        tone: "success",
        lines: [
          "当初予算を公開しました。年度のページと、トップ・会期のページに出ます。",
        ],
      };
    case "budget_updated":
      return {
        tone: "success",
        lines: ["公開している当初予算を、保存した内容に更新しました。"],
      };
    case "budget_unpublished":
      return {
        tone: "success",
        lines: [
          "当初予算を非公開（下書き）にしました。公開ページから外れます。",
        ],
      };
    case "budget_publish_blocked":
      return {
        tone: "caution",
        lines: [
          "公開しませんでした。総額・時点の日付・分野ごとの金額・出典がそろっているかを確かめてください。",
        ],
      };
    case "error_report_resolved":
      return {
        tone: "success",
        lines: [
          "報告を対応済みにしました。対応済みの報告は、決まった日数がたつと消えます。",
        ],
      };
    case "error_report_reopened":
      return {
        tone: "success",
        lines: ["報告を未対応に戻しました。"],
      };
    case "error_report_note_saved":
      return { tone: "success", lines: ["メモを保存しました。"] };
    case "interview_created":
      return {
        tone: "success",
        lines: [
          "AI インタビューを作りました（閉じたまま）。聞きたいことと質問の柱を書いて保存し、開いてください。",
        ],
      };
    case "interview_saved":
      return { tone: "success", lines: ["インタビューの設定を保存しました。"] };
    case "interview_opened":
      return {
        tone: "success",
        lines: [
          "AI インタビューを開きました。議案のページに入口が出ます（数分かかることがあります）。",
        ],
      };
    case "interview_closed":
      return {
        tone: "success",
        lines: ["AI インタビューを閉じました。受け付けた回答は残っています。"],
      };
    case "interview_open_blocked":
      return {
        tone: "caution",
        lines: [
          "開けませんでした。聞きたいことと、3〜5個の質問の柱を保存してから開いてください。議案と解説が公開されていることも確かめてください。",
        ],
      };
    case "interview_intake_stopped":
      return {
        tone: "success",
        lines: [
          "サイト全体で、AI インタビューの受け付けを止めました。議案のページの入口も消えます（数分かかることがあります）。",
        ],
      };
    case "interview_intake_resumed":
      return {
        tone: "success",
        lines: ["サイト全体で、AI インタビューの受け付けを再開しました。"],
      };
    case "interview_response_included":
      return {
        tone: "success",
        lines: ["回答を、レポートに含めるとしました。"],
      };
    case "interview_response_excluded":
      return {
        tone: "success",
        lines: ["回答を、レポートに含めないとしました。"],
      };
    case "interview_response_deleted":
      return {
        tone: "success",
        lines: [
          "回答を消しました。操作の記録には、回答の番号と受け付けた日時だけを残しました。",
        ],
      };
    case "interview_ai_check_done":
      return { tone: "success", lines: ["AI の確認をやり直しました。"] };
    case "interview_ai_check_failed":
      return {
        tone: "caution",
        lines: [
          "AI の確認ができませんでした。LLM のキーと「AI の下書き」の画面の記録を確かめ、少し待ってからやり直してください。",
        ],
      };
    case "interview_report_started":
      return {
        tone: "success",
        lines: [
          `AI に、「含める」とした回答${count}件からレポートを作らせ始めました。数分かかります。しばらくしてから、この画面を読み込み直してください。`,
          "できたレポートは、この画面の書きかけの版に入ります。公開ページは、確かめて公開するまで変わりません。",
        ],
      };
    case "interview_report_running":
      return {
        tone: "caution",
        lines: [
          "このインタビューのレポートを作っているところのため、起動しませんでした。終わってから、もう一度押してください。",
        ],
      };
    case "interview_report_no_material":
      return {
        tone: "caution",
        lines: [
          "「含める」とした回答がないため、レポートを作りませんでした。回答を読んで、レポートに含めるかを決めてください。",
        ],
      };
    case "interview_report_too_large":
      return {
        tone: "caution",
        lines: [
          "「含める」とした回答が多すぎるため、レポートを作りませんでした（回答の数か文字数が上限を超えています）。",
        ],
      };
    case "interview_report_saved":
      return {
        tone: "success",
        lines: [
          "レポートを保存しました。公開ページに出すには、確かめる項目を見てから「公開」の操作をしてください。",
        ],
      };
    case "interview_report_stale":
      return {
        tone: "caution",
        lines: [
          "保存（公開）しませんでした。見ているあいだに、レポートが作り直されたか、ほかの人が保存しています。新しい内容を確かめてから、もう一度操作してください。",
        ],
      };
    case "interview_report_copied":
      return {
        tone: "caution",
        lines: [
          "公開しませんでした。回答の文を長く写している疑いのある欄があります。印の付いた欄を言い換えて保存してから、公開してください。",
        ],
      };
    case "interview_report_too_few_responses":
      return {
        tone: "caution",
        lines: [
          `公開しませんでした。もとにした回答が${INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES}件より少ないレポートは、公開できません（少ないと、1人ずつの声に近くなるため）。「含める」とした回答が${INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES}件以上になってから、作り直してください。`,
        ],
      };
    case "interview_report_published":
      return {
        tone: "success",
        lines: [
          "レポートを公開しました。レポートのページと、議案のページからのリンクが出ます（数分かかることがあります）。",
        ],
      };
    case "interview_report_updated":
      return {
        tone: "success",
        lines: ["公開中のレポートを、保存した内容に更新しました。"],
      };
    case "interview_report_unpublished":
      return {
        tone: "success",
        lines: [
          "レポートを非公開（下書き）にしました。公開ページから外れます。",
        ],
      };
    case "chat_conversation_deleted":
      return {
        tone: "success",
        lines: [
          "AI チャットの会話を消しました。操作の記録には、議案と会話の始まった日時だけを残しました。",
        ],
      };
    case "theme_created":
      return {
        tone: "success",
        lines: [
          "テーマを足しました。トップとテーマの一覧に出ます。議案の画面で、議案に付けてください。",
        ],
      };
    case "theme_saved":
      return { tone: "success", lines: ["テーマを保存しました。"] };
    case "theme_deleted":
      return {
        tone: "success",
        lines: [
          `テーマを消しました。付いていた議案${count}件から外れました（議案は消えていません）。`,
        ],
      };
    case "bill_themes_saved":
      return { tone: "success", lines: ["議案のテーマを保存しました。"] };
    case "featured":
      return {
        tone: "success",
        lines: [
          count === 0
            ? "すでに注目の議案になっていました。"
            : "注目の議案にしました。公開している議案なら、トップに出ます。",
        ],
      };
    case "unfeatured":
      return {
        tone: "success",
        lines: [
          count === 0
            ? "すでに注目の議案から外れていました。"
            : "注目の議案から外しました。トップに出なくなります。",
        ],
      };
    case "import_running":
      return {
        tone: "caution",
        lines: [
          "取り込みを実行中のため、起動しませんでした。終わってから、もう一度押してください。",
        ],
      };
    case "admin_created":
      return {
        tone: "success",
        lines: [
          "管理者を追加しました。このサイトからはメールを送りません。",
          "仮のパスワードは、メールやチャットに残さず、会ったときや電話など別の手段で本人に伝えてください。本人は、最初にログインしたあとにパスワードを変えます。",
        ],
      };
    case "admin_suspended":
      return {
        tone: "success",
        lines: [
          "管理者を停止しました。ログインしていた画面も、すぐに使えなくなります。",
        ],
      };
    case "admin_resumed":
      return {
        tone: "success",
        lines: ["管理者を再開しました。またログインできます。"],
      };
    case "admin_two_factor_reset":
      return {
        tone: "success",
        lines: [
          "2要素認証を外しました。その人は、次にパスワードでログインすると、アカウントの画面で2要素認証を設定し直すまで、ほかの画面を使えません。そのことを本人に伝えてください。",
        ],
      };
    case "admin_password_reset":
      return {
        tone: "success",
        lines: [
          "仮のパスワードを設定しました。ログインしていた画面は使えなくなります。",
          "仮のパスワードは、別の手段で本人に伝えてください。本人は、ログインしたあとにパスワードを変えます。",
        ],
      };
    case "suspend_refused":
      return {
        tone: "caution",
        lines: [
          "停止しませんでした。自分自身と、最後の1人の有効な管理者は停止できません。一覧で、いまの状態を確かめてください。",
        ],
      };
    case "already_done":
      return {
        tone: "caution",
        lines: [
          "すでにその状態になっていました。ほかの人が先に操作したかもしれません。一覧で、いまの状態を確かめてください。",
        ],
      };
    case "must_change_password":
      return {
        tone: "caution",
        lines: [
          "仮のパスワードでログインしています。管理画面を使う前に、パスワードを変えてください。",
        ],
      };
    case "must_enable_two_factor":
      return {
        tone: "caution",
        lines: [
          "2要素認証が有効になっていません。管理画面を使う前に、下の「2要素認証」で有効にしてください。",
        ],
      };
    case "password_changed":
      return {
        tone: "success",
        lines: ["パスワードを変えました。ほかの端末でのログインは切れました。"],
      };
    case "two_factor_disabled":
      return {
        tone: "success",
        lines: [
          "認証アプリの登録を消しました。新しい端末で、下の「2要素認証」から設定し直してください。設定し直すまで、管理画面のほかの画面は開けません。",
        ],
      };
    case "two_factor_setup_cancelled":
      return {
        tone: "success",
        lines: ["2要素認証の設定を取りやめました。"],
      };
  }
}
