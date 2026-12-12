import { Link } from "@void/react";
import type { RouteUrl } from "void/routes";
import { CheckCircle2, Play, Send, X } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  INTERVIEW_CONSENT_ITEMS,
  INTERVIEW_CONSENT_LABEL,
  INTERVIEW_CONSENT_VERSION,
} from "../../shared/data/interview-consent.ts";
import {
  INTERVIEW_STANCES,
  type InterviewStance,
} from "../../shared/types/interview-values.ts";
import {
  type InterviewFailureReason,
  readInterviewFailureReason,
  readInterviewNextResponse,
  readInterviewSummaryResponse,
} from "../../shared/utils/interview-api.ts";
import {
  countAnswers,
  type InterviewTurnInput,
  interviewAnswerSchema,
} from "../../shared/utils/interview-input.ts";
import {
  describeInterviewFailure,
  INTERVIEW_STANCE_LABELS,
} from "../../shared/utils/interview-labels.ts";
import {
  INTERVIEW_NEXT_ENDPOINT,
  INTERVIEW_SUBMIT_ENDPOINT,
  INTERVIEW_SUMMARY_ENDPOINT,
  MAX_INTERVIEW_ANSWER_LENGTH,
  MAX_INTERVIEW_QUESTIONS,
  MIN_INTERVIEW_QUESTIONS,
} from "../../shared/utils/interview-settings.ts";

const CONSENT_REQUIRED_MESSAGE =
  "始めるには、上のことに同意するチェックを入れてください";

type Phase =
  | "consent"
  | "asking"
  | "answering"
  | "summarizing"
  | "review"
  | "submitting"
  | "done"
  | "stopped";

/** 失敗したときに、もう一度押すと行うこと。 */
type RetryAction =
  | { kind: "next"; transcript: InterviewTurnInput[] }
  | { kind: "summary"; transcript: InterviewTurnInput[] }
  | { kind: "submit" };

const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-transparent bg-brand-gradient px-5 py-2 font-bold text-primary-ink disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-5 py-2 font-bold text-primary disabled:cursor-not-allowed disabled:opacity-60";

type PostResult =
  | { ok: true; json: unknown }
  | { ok: false; reason: InterviewFailureReason | "network" };

async function post(endpoint: string, body: unknown): Promise<PostResult> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 回数を数えるための Cookie（このサイトの /api/interview だけに付くもの）を送り、受け取る。
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      // 読めなければ下で error にする。
    }
    if (!response.ok) {
      return { ok: false, reason: readInterviewFailureReason(json) };
    }
    return { ok: true, json };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * AI インタビューの画面（#88）。同意 → 立場（任意）→ 対話 → 要約 → 送る／やめる。
 *
 * - 対話の本文は、この画面のメモリ（React の状態）にだけ持つ。localStorage・sessionStorage・
 *   Cookie に本文を入れない。サーバーは「送る」を押すまで保存しない
 * - 1問ごとに、これまでの対話の全部を API に送る（サーバーは何も覚えていない）
 * - 「やめる」を押すと、画面の対話を消す（何も送らない）
 * - ページはエッジキャッシュに載るので、利用者ごとの値を埋め込まない。匿名のセッションの
 *   Cookie は、最初に API を呼んだときに API が発行する
 * - 画面の JavaScript が動くまでは、始められない（その旨を出す）
 * - AI の質問・要約は文字として出す（HTML として読ませない。リンクにもしない）
 */
export function InterviewFlow({ billPath }: { billPath: RouteUrl }) {
  // API には、議案のページのパスを送る（どの議案のインタビューか）。
  const pagePath = billPath;
  const id = useId();
  const consentId = `${id}-consent`;
  const consentErrorId = `${id}-consent-error`;
  const answerId = `${id}-answer`;
  const answerHintId = `${id}-answer-hint`;
  const answerErrorId = `${id}-answer-error`;
  const questionId = `${id}-question`;
  const consentRef = useRef<HTMLInputElement>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const phaseHeadingRef = useRef<HTMLHeadingElement>(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("consent");
  const [consented, setConsented] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [stance, setStance] = useState<InterviewStance | null>(null);
  const [transcript, setTranscript] = useState<InterviewTurnInput[]>([]);
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const [alertText, setAlertText] = useState<string | null>(null);
  const [retry, setRetry] = useState<RetryAction | null>(null);
  const [confirmingStop, setConfirmingStop] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  // 答えている途中でページを離れようとしたら、ブラウザに確かめさせる（答えが消えるため）。
  const inProgress =
    phase !== "consent" && phase !== "done" && phase !== "stopped";
  useEffect(() => {
    if (!inProgress) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [inProgress]);

  // 段階が変わったら、その段階の見出しにフォーカスを移す（読み上げで分かるように）。
  useEffect(() => {
    if (phase === "review" || phase === "done" || phase === "stopped") {
      phaseHeadingRef.current?.focus();
    }
  }, [phase]);

  // 質問が出たら、答えの欄にフォーカスを移す。画面に描き終えてから移す（描く前に
  // 移そうとすると、欄がまだ押せない状態で、フォーカスが移らないことがある）。
  useEffect(() => {
    if (phase === "answering" && question !== null) {
      answerRef.current?.focus();
    }
  }, [phase, question]);

  function fail(reason: InterviewFailureReason | "network", next: RetryAction) {
    setAlertText(describeInterviewFailure(reason));
    setStatusText("");
    // ページを読み込み直すしかないものは、もう一度押させない。
    const retryable = ![
      "consent_outdated",
      "not_accepting",
      "page_not_found",
      "unavailable",
      "invalid",
      "unsupported",
      "forbidden",
      "session_daily",
      "site_daily",
    ].includes(reason);
    setRetry(retryable ? next : null);
  }

  async function askNext(current: InterviewTurnInput[]) {
    setPhase("asking");
    setAlertText(null);
    setRetry(null);
    setStatusText("AI が次の質問を考えています。");
    const result = await post(INTERVIEW_NEXT_ENDPOINT, {
      pagePath,
      consentVersion: INTERVIEW_CONSENT_VERSION,
      transcript: current,
    });
    const parsed = result.ok ? readInterviewNextResponse(result.json) : null;
    if (!result.ok || parsed === null) {
      fail(result.ok ? "error" : result.reason, {
        kind: "next",
        transcript: current,
      });
      return;
    }
    if (parsed.kind === "finished") {
      await requestSummary(current);
      return;
    }
    setQuestion(parsed.question);
    setPhase("answering");
    setStatusText(
      `質問 ${countAnswers(current) + 1}：AI が質問しました。答えを書いてください。`
    );
  }

  async function requestSummary(current: InterviewTurnInput[]) {
    setPhase("summarizing");
    setQuestion(null);
    setAlertText(null);
    setRetry(null);
    setStatusText("AI があなたの答えをまとめています。");
    const result = await post(INTERVIEW_SUMMARY_ENDPOINT, {
      pagePath,
      consentVersion: INTERVIEW_CONSENT_VERSION,
      transcript: current,
    });
    const parsed = result.ok ? readInterviewSummaryResponse(result.json) : null;
    if (!result.ok || parsed === null) {
      fail(result.ok ? "error" : result.reason, {
        kind: "summary",
        transcript: current,
      });
      return;
    }
    setSummary(parsed.summary);
    setPhase("review");
    setStatusText("");
  }

  async function submit() {
    if (summary === null) {
      return;
    }
    setPhase("submitting");
    setAlertText(null);
    setRetry(null);
    setStatusText("送っています。");
    const result = await post(INTERVIEW_SUBMIT_ENDPOINT, {
      pagePath,
      consentVersion: INTERVIEW_CONSENT_VERSION,
      transcript,
      stance,
      summary,
    });
    if (!result.ok) {
      setPhase("review");
      fail(result.reason, { kind: "submit" });
      return;
    }
    // 送ったあとは、画面のメモリからも消す。
    setTranscript([]);
    setSummary(null);
    setPhase("done");
    setStatusText("");
  }

  function runRetry() {
    if (!retry) {
      return;
    }
    if (retry.kind === "next") {
      void askNext(retry.transcript);
    } else if (retry.kind === "summary") {
      void requestSummary(retry.transcript);
    } else {
      void submit();
    }
  }

  function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) {
      return;
    }
    if (!consented) {
      setConsentError(CONSENT_REQUIRED_MESSAGE);
      consentRef.current?.focus();
      return;
    }
    setConsentError(null);
    setTranscript([]);
    void askNext([]);
  }

  function handleAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== "answering" || question === null) {
      return;
    }
    const parsed = interviewAnswerSchema.safeParse(answer);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? null;
      setAnswerError(message);
      setAlertText(message);
      answerRef.current?.focus();
      return;
    }
    const next: InterviewTurnInput[] = [
      ...transcript,
      { role: "interviewer", content: question },
      { role: "participant", content: parsed.data },
    ];
    setTranscript(next);
    setQuestion(null);
    setAnswer("");
    setAnswerError(null);
    if (countAnswers(next) >= MAX_INTERVIEW_QUESTIONS) {
      void requestSummary(next);
    } else {
      void askNext(next);
    }
  }

  function handleAnswerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl（Mac は Command）と Enter で送る。Enter だけなら改行。
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function finishEarly() {
    if (countAnswers(transcript) < MIN_INTERVIEW_QUESTIONS) {
      return;
    }
    setAnswer("");
    setAnswerError(null);
    void requestSummary(transcript);
  }

  function stop() {
    setTranscript([]);
    setQuestion(null);
    setAnswer("");
    setSummary(null);
    setRetry(null);
    setAlertText(null);
    setStatusText("");
    setConfirmingStop(false);
    setPhase("stopped");
  }

  const answers = countAnswers(transcript);
  const busy =
    phase === "asking" || phase === "summarizing" || phase === "submitting";

  if (phase === "done") {
    return (
      <section
        aria-labelledby={`${id}-done`}
        className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
      >
        <h2
          id={`${id}-done`}
          ref={phaseHeadingRef}
          tabIndex={-1}
          className="flex items-center gap-2 text-xl font-bold"
        >
          <CheckCircle2 aria-hidden="true" className="size-6 text-primary" />
          受け付けました
        </h2>
        <p className="leading-relaxed">
          答えてくださって、ありがとうございました。集めた答えはまとめてレポートにし、このサイトで公開します。
        </p>
        <p className="text-sm leading-relaxed text-ink-muted">
          名前や連絡先を受け取っていないので、送った答えを取り消すことはできません。
        </p>
        <p>
          <Link href={billPath} className={secondaryButton}>
            議案のページにもどる
          </Link>
        </p>
      </section>
    );
  }

  if (phase === "stopped") {
    return (
      <section
        aria-labelledby={`${id}-stopped`}
        className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
      >
        <h2
          id={`${id}-stopped`}
          ref={phaseHeadingRef}
          tabIndex={-1}
          className="text-xl font-bold"
        >
          インタビューをやめました
        </h2>
        <p className="leading-relaxed">
          答えは送っていません（このサイトには保存していません）。画面の答えも消しました。
        </p>
        <p className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              setConsented(false);
              setPhase("consent");
            }}
          >
            はじめからやり直す
          </button>
          <Link href={billPath} className={secondaryButton}>
            議案のページにもどる
          </Link>
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4">
      <h2 id={`${id}-heading`} className="text-xl font-bold">
        {phase === "consent" ? "始める前に" : "インタビュー"}
      </h2>

      {phase === "consent" ? (
        <form
          // JavaScript が動かないまま送られても、何も保存されない（API は JSON でないものを
          // 断る）。始めるボタンは、動くまで押せない。
          method="post"
          action={INTERVIEW_NEXT_ENDPOINT}
          noValidate
          onSubmit={handleStart}
          className="space-y-5 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <div className="space-y-2">
            <p className="font-bold">次のことを読んでから、始めてください。</p>
            <ul className="list-disc space-y-2 pl-5 leading-relaxed">
              {INTERVIEW_CONSENT_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-sm text-ink-muted">
              くわしくは
              <Link
                href="/privacy#ai-interview"
                className="text-primary underline underline-offset-4"
              >
                プライバシーポリシー
              </Link>
              をご覧ください。
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={consentId}
              className="flex min-h-11 items-center gap-3 font-bold"
            >
              <input
                ref={consentRef}
                id={consentId}
                type="checkbox"
                name="consent"
                checked={consented}
                disabled={!ready}
                onChange={(event) => {
                  setConsented(event.target.checked);
                  if (event.target.checked) {
                    setConsentError(null);
                  }
                }}
                aria-invalid={consentError ? true : undefined}
                aria-describedby={consentError ? consentErrorId : undefined}
                className="size-5 accent-primary"
              />
              {INTERVIEW_CONSENT_LABEL}
            </label>
            <p id={consentErrorId} className="text-sm text-danger empty:hidden">
              {consentError}
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="font-bold">
              あなたの立場（任意。選ばなくても始められます）
            </legend>
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name="stance"
                  value=""
                  checked={stance === null}
                  disabled={!ready}
                  onChange={() => setStance(null)}
                  className="size-5 accent-primary"
                />
                選ばない
              </label>
              {INTERVIEW_STANCES.map((value) => (
                <label key={value} className="flex min-h-11 items-center gap-3">
                  <input
                    type="radio"
                    name="stance"
                    value={value}
                    checked={stance === value}
                    disabled={!ready}
                    onChange={() => setStance(value)}
                    className="size-5 accent-primary"
                  />
                  {INTERVIEW_STANCE_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>

          {!ready && (
            <p className="rounded-xl bg-surface-muted p-3 text-sm">
              インタビューは、画面の JavaScript が動いてから始められます。
            </p>
          )}

          <button type="submit" disabled={!ready} className={primaryButton}>
            <Play aria-hidden="true" className="size-4" />
            同意して始める
          </button>
        </form>
      ) : (
        <div className="space-y-5 rounded-2xl bg-surface p-5 sm:p-6">
          <p className="text-sm text-ink-muted">
            答えた質問 {answers}（{MIN_INTERVIEW_QUESTIONS}〜
            {MAX_INTERVIEW_QUESTIONS}つで終わります）。
            <strong>
              名前・住所・連絡先など、だれか分かることは書かないでください。
            </strong>
          </p>

          {(transcript.length > 0 || question !== null) && (
            <ol aria-label="これまでの質問と答え" className="space-y-4">
              {transcript.map((turn, index) =>
                turn.role === "interviewer" ? (
                  <li
                    // 対話は、足すだけで並べ替えない。
                    // biome-ignore lint/suspicious/noArrayIndexKey: 対話は足すだけで並べ替えない
                    key={index}
                    className="max-w-[90%] rounded-2xl bg-surface-muted px-4 py-3"
                  >
                    <p className="text-xs font-bold text-ink-muted">
                      AI の質問
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {turn.content}
                    </p>
                  </li>
                ) : (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: 対話は足すだけで並べ替えない
                    key={index}
                    className="ml-auto max-w-[90%] rounded-2xl border border-line-strong px-4 py-3"
                  >
                    <p className="text-xs font-bold text-ink-muted">
                      あなたの答え
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {turn.content}
                    </p>
                  </li>
                )
              )}
              {question !== null && (
                <li className="max-w-[90%] rounded-2xl bg-surface-muted px-4 py-3">
                  <p className="text-xs font-bold text-ink-muted">AI の質問</p>
                  <p
                    id={questionId}
                    className="whitespace-pre-wrap leading-relaxed"
                  >
                    {question}
                  </p>
                </li>
              )}
            </ol>
          )}

          {/* 読み上げで伝わるように、知らせる場所は最初から置いておき、中身だけを入れ替える。 */}
          <output className="block text-sm text-ink-muted empty:hidden">
            {statusText}
          </output>
          <div
            role="alert"
            className="rounded-xl border border-danger px-3 py-2 text-sm text-danger empty:hidden"
          >
            {alertText}
          </div>
          {retry && !busy && (
            <button
              type="button"
              className={secondaryButton}
              onClick={runRetry}
            >
              もう一度試す
            </button>
          )}

          {phase === "answering" && question !== null && (
            <form
              method="post"
              action={INTERVIEW_NEXT_ENDPOINT}
              noValidate
              onSubmit={handleAnswer}
              className="space-y-3"
            >
              <div className="space-y-1">
                <label htmlFor={answerId} className="block font-bold">
                  あなたの答え
                </label>
                <p id={answerHintId} className="text-sm text-ink-muted">
                  {MAX_INTERVIEW_ANSWER_LENGTH}文字まで。Ctrl（Mac は
                  Command）と Enter
                  でも送れます。答えたくないときは、そう書いてください。
                </p>
                <textarea
                  ref={answerRef}
                  id={answerId}
                  name="answer"
                  rows={4}
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  onKeyDown={handleAnswerKeyDown}
                  maxLength={MAX_INTERVIEW_ANSWER_LENGTH}
                  aria-invalid={answerError ? true : undefined}
                  aria-describedby={[
                    questionId,
                    answerHintId,
                    ...(answerError ? [answerErrorId] : []),
                  ].join(" ")}
                  className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger"
                />
                <p
                  id={answerErrorId}
                  className="text-sm text-danger empty:hidden"
                >
                  {answerError}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primaryButton}>
                  <Send aria-hidden="true" className="size-4" />
                  答える
                </button>
                {answers >= MIN_INTERVIEW_QUESTIONS && (
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={finishEarly}
                  >
                    ここで終えて、まとめに進む
                  </button>
                )}
              </div>
            </form>
          )}

          {(phase === "review" || phase === "submitting") &&
            summary !== null && (
              <div className="space-y-3">
                <h3
                  ref={phaseHeadingRef}
                  tabIndex={-1}
                  className="text-lg font-bold"
                >
                  AI がまとめた、あなたの答え
                </h3>
                <p className="whitespace-pre-wrap rounded-xl border border-line-strong p-4 leading-relaxed">
                  {summary}
                </p>
                <p className="text-sm leading-relaxed">
                  上の質問と答え、このまとめ、選んだ立場（
                  {stance ? INTERVIEW_STANCE_LABELS[stance] : "選ばない"}
                  ）を送ります。まとめが答えとちがうときや、送りたくないときは「やめる」を押してください（何も保存しません）。
                </p>
                <button
                  type="button"
                  className={primaryButton}
                  disabled={phase === "submitting"}
                  onClick={() => void submit()}
                >
                  <Send aria-hidden="true" className="size-4" />
                  {phase === "submitting" ? "送っています…" : "送る"}
                </button>
              </div>
            )}

          <div className="border-t border-line pt-4">
            {confirmingStop ? (
              <div className="space-y-2">
                <p className="leading-relaxed">
                  やめると、ここまでの答えは消え、何も送りません。やめますか？
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={stop}
                  >
                    <X aria-hidden="true" className="size-4" />
                    やめる
                  </button>
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => setConfirmingStop(false)}
                  >
                    続ける
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={secondaryButton}
                disabled={phase === "submitting"}
                onClick={() => setConfirmingStop(true)}
              >
                <X aria-hidden="true" className="size-4" />
                やめる（何も送らない）
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
