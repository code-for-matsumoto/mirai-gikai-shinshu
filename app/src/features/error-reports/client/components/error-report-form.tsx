import { Link } from "@void/react";
import { CircleCheck, Send } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ISSUES_URL } from "#src/lib/site.ts";
import {
  describeReportFailure,
  type ErrorReportResponse,
  REPORT_BODY_FIELD,
  REPORT_HONEYPOT_FIELD,
  reportBodySchema,
} from "../../shared/utils/error-report-input.ts";
import {
  MAX_REPORT_BODY_LENGTH,
  RESOLVED_REPORT_RETENTION_DAYS,
} from "../../shared/utils/error-report-settings.ts";

/** 報告を送る API（routes/api/error-reports.ts）。 */
const ENDPOINT = "/api/error-reports";

const linkClass = "text-primary underline underline-offset-4";

type FailureReason =
  | Exclude<ErrorReportResponse, { ok: true }>["reason"]
  | "network";

/**
 * 公開ページの「誤りを知らせる」フォーム。名前や連絡先は求めない。
 *
 * - ページはエッジキャッシュに載るので、利用者ごとの値（CSRF トークンなど）は
 *   埋め込まない。送るのは、本文・このページのパス・人には見えない欄（ハニーポット）
 * - 送信は、画面の JavaScript が動き出してから、JSON で API に送る（Cookie は送らない）。
 *   動き出すまでは送信のボタンを押せない。押せないボタンしかないフォームは、
 *   Enter キーでも送られない（本文が URL のクエリに載らないようにするため）
 * - 送ったあとは、フォームを「受け付けました」の知らせに替え、そこへフォーカスを移す
 * - 入力の誤りは、欄の下と、フォームの上の知らせ（role="alert"）に出す
 */
export function ErrorReportForm({ pagePath }: { pagePath: string }) {
  const id = useId();
  const bodyId = `${id}-body`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<FailureReason | null>(null);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (done) {
      doneRef.current?.focus();
    }
  }, [done]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const data = new FormData(event.currentTarget);
    const body = reportBodySchema.safeParse(data.get(REPORT_BODY_FIELD));
    if (!body.success) {
      setFieldError(body.error.issues[0]?.message ?? null);
      setFailure("invalid");
      textareaRef.current?.focus();
      return;
    }
    setPending(true);
    setFieldError(null);
    setFailure(null);
    let result: ErrorReportResponse;
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Cookie（管理者のログインなど）は送らない。この API は使わない。
        credentials: "omit",
        body: JSON.stringify({
          pagePath,
          [REPORT_BODY_FIELD]: body.data,
          [REPORT_HONEYPOT_FIELD]: data.get(REPORT_HONEYPOT_FIELD) ?? "",
        }),
      });
      result = (await response.json()) as ErrorReportResponse;
    } catch {
      setPending(false);
      setFailure("network");
      return;
    }
    setPending(false);
    if (result.ok) {
      setDone(true);
      return;
    }
    setFailure(result.reason);
    const message = result.errors?.[REPORT_BODY_FIELD];
    if (message) {
      setFieldError(message);
      textareaRef.current?.focus();
    }
  }

  if (done) {
    return (
      // biome-ignore lint/a11y/useSemanticElements: <output> には段落を入れられないため
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className="flex gap-2 rounded-xl border border-primary bg-surface-muted p-4"
      >
        <CircleCheck
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-primary"
        />
        <div className="space-y-1">
          <p className="font-bold">受け付けました。ありがとうございました。</p>
          <p className="text-sm leading-relaxed">
            運営者が出典の資料で確かめ、誤りなら直して、
            <Link href="/corrections" className={linkClass}>
              訂正の履歴
            </Link>
            に載せます。返事はしません。
          </p>
        </div>
      </div>
    );
  }

  const alertText = failure ? describeReportFailure(failure) : null;
  const describedBy = fieldError ? `${hintId} ${errorId}` : hintId;

  return (
    <form
      // JavaScript が動かないまま送られても、本文が URL に載らないよう POST にする
      // （API は JSON でないものを断る）。
      method="post"
      action={ENDPOINT}
      noValidate
      onSubmit={handleSubmit}
      aria-busy={pending}
      className="space-y-4"
    >
      <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
        <li>
          <strong>
            名前・住所・電話番号・メールアドレスなど、個人の情報は書かないでください。
          </strong>
        </li>
        <li>
          返事はしません。やりとりが必要なときは、GitHub の
          <a href={ISSUES_URL} className={linkClass}>
            Issue
          </a>
          で知らせてください（Issue はだれでも読めます）。
        </li>
        <li>
          報告は公開しません。運営者だけが読み、誤りを直すために使います。
        </li>
        <li>
          受け取るのは、書いた文章とこのページの URL だけです。対応を終えてから
          {RESOLVED_REPORT_RETENTION_DAYS}日で消します（
          <Link href="/privacy#error-reports" className={linkClass}>
            プライバシーポリシー
          </Link>
          ）。
        </li>
      </ul>

      {/*
       * 読み上げで伝わるように、知らせる場所（role="alert"）は最初から置いておき、
       * 中身だけを入れ替える。
       */}
      <div
        role="alert"
        className="rounded-xl border border-danger px-3 py-2 text-sm text-danger empty:hidden"
      >
        {alertText}
      </div>

      <div className="space-y-1">
        <label htmlFor={bodyId} className="block font-bold">
          どこが、どう違っていますか（必須）
        </label>
        <p id={hintId} className="text-sm text-ink-muted">
          根拠になる資料（県議会のページなど）の URL
          があれば、あわせて書いてください。
          {MAX_REPORT_BODY_LENGTH}文字まで。
        </p>
        <textarea
          ref={textareaRef}
          id={bodyId}
          name={REPORT_BODY_FIELD}
          rows={5}
          required
          maxLength={MAX_REPORT_BODY_LENGTH}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy}
          className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger"
        />
        <p id={errorId} className="text-sm text-danger empty:hidden">
          {fieldError}
        </p>
      </div>

      {/*
       * 人には見えない欄（ハニーポット）。画面にも読み上げにも出ない。
       * 機械がすべての欄を埋めて送ると、ここに値が入る。
       */}
      <div hidden>
        <label htmlFor={`${id}-website`}>この欄は空のままにしてください</label>
        <input
          id={`${id}-website`}
          type="text"
          name={REPORT_HONEYPOT_FIELD}
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      <button
        type="submit"
        disabled={!ready || pending}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-transparent bg-brand-gradient px-5 py-2 font-bold text-primary-ink disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Send aria-hidden="true" className="size-4" />
        {pending ? "送っています…" : "送る"}
      </button>
    </form>
  );
}
