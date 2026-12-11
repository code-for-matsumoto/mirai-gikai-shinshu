import { Link } from "@void/react";
import {
  MessageCirclePlus,
  MessageCircleQuestion,
  Send,
  Square,
} from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  buildChatMessages,
  type ChatExchange,
  chatQuestionSchema,
} from "../../shared/utils/chat-input.ts";
import { describeChatFailure } from "../../shared/utils/chat-labels.ts";
import {
  CHAT_ENDPOINT,
  CHAT_RETENTION_DAYS,
  MAX_CHAT_HISTORY_EXCHANGES,
  MAX_CHAT_QUESTION_LENGTH,
} from "../../shared/utils/chat-settings.ts";
import {
  type ChatFailureReason,
  type ChatSourceLink,
  readChatFailureReason,
  splitChatStreamChunk,
} from "../../shared/utils/chat-stream.ts";
import { createConversationId } from "../../shared/utils/conversation-id.ts";
import { ChatAnswer } from "./chat-answer.tsx";

/** 質問の例。押すと欄に入る（送りはしない）。 */
const EXAMPLE_QUESTIONS = [
  "この議案で、何が変わりますか？",
  "だれに関係がありますか？",
  "いま、どこまで決まっていますか？",
] as const;

const linkClass = "text-primary underline underline-offset-4";

type ExchangeStatus = "streaming" | "done" | "truncated" | "stopped" | "failed";

type Exchange = ChatExchange & {
  id: number;
  status: ExchangeStatus;
  sources: ChatSourceLink[];
  /** 答えられなかったときの知らせ（決まった文）。 */
  failure: string | null;
};

/**
 * 議案のページの「AI に質問する」の欄（#36）。公開している解説がある議案で、
 * LLM のキーがあるときだけ出す（pages/sessions/[sessionSlug]/bills/[billSlug].server.ts）。
 *
 * - 画面の会話は、この画面のメモリ（React の状態）にだけ持つ。localStorage・sessionStorage・
 *   Cookie に本文を入れない。ページを離れると画面からは消える
 * - サーバーは、質問と答えを CHAT_RETENTION_DAYS 日保存する（2026-12-11 に運営者が決めた）。
 *   送る前に読めるところに、そう書く（「ページを離れると消える」とは書かない）
 * - 質問のたびに、直近のやりとり（MAX_CHAT_HISTORY_EXCHANGES 個まで）と質問、会話の鍵
 *   （会話ごとの乱数。メモリにだけ持つ）を API に送る
 * - 答えは文字として出す（HTML として読ませない）。[出典N] は、サーバーが送った出典の
 *   一覧の URL にだけリンクする。答えの中の URL はリンクにしない
 * - ページはエッジキャッシュに載るので、利用者ごとの値を埋め込まない。匿名のセッションの
 *   Cookie は、最初に質問を送ったときに API が発行する
 * - 画面の JavaScript が動くまでは、送れない（その旨を出す）
 * - 答えが流れている間は読み上げに出さず、出終わったら role="status" で知らせる
 */
export function BillChatSection({ pagePath }: { pagePath: string }) {
  const id = useId();
  const questionId = `${id}-question`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const nextIdRef = useRef(1);
  const conversationIdRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [alertText, setAlertText] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    setReady(true);
    return () => abortRef.current?.abort();
  }, []);

  function update(exchangeId: number, change: (item: Exchange) => Exchange) {
    setExchanges((items) =>
      items.map((item) => (item.id === exchangeId ? change(item) : item))
    );
  }

  function fail(
    exchangeId: number,
    reason: ChatFailureReason | "network" | "stream"
  ) {
    const message = describeChatFailure(reason);
    update(exchangeId, (item) => ({
      ...item,
      status: "failed",
      failure: message,
    }));
    setAlertText(message);
    setStatusText("");
  }

  async function ask(text: string) {
    const parsed = chatQuestionSchema.safeParse(text);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? null;
      setFieldError(message);
      setAlertText(message);
      textareaRef.current?.focus();
      return;
    }
    const asked = parsed.data;
    const history = exchanges.filter(
      (item) =>
        (item.status === "done" || item.status === "truncated") &&
        item.answer.trim() !== ""
    );
    const messages = buildChatMessages(history, asked);
    conversationIdRef.current ??= createConversationId();
    const conversationId = conversationIdRef.current;
    const exchangeId = nextIdRef.current++;
    setExchanges((items) => [
      ...items,
      {
        id: exchangeId,
        question: asked,
        answer: "",
        status: "streaming",
        sources: [],
        failure: null,
      },
    ]);
    setQuestion("");
    setFieldError(null);
    setAlertText(null);
    setStatusText("答えを作っています。");
    setPending(true);
    // 送るボタンは答えを作る間は押せなくなるので、フォーカスを欄に置く（次の質問を書ける）。
    textareaRef.current?.focus();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 回数を数えるための Cookie（このサイトの /api/chat だけに付くもの）を送り、受け取る。
        credentials: "same-origin",
        body: JSON.stringify({ pagePath, conversationId, messages }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        let reason: ChatFailureReason = "error";
        try {
          reason = readChatFailureReason(await response.json());
        } catch {
          // 読めなければ error のまま。
        }
        fail(exchangeId, reason);
        return;
      }
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let rest = "";
      let finished = false;
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        const split = splitChatStreamChunk(rest, value);
        rest = split.rest;
        for (const event of split.events) {
          if (event.type === "sources") {
            update(exchangeId, (item) => ({ ...item, sources: event.sources }));
          } else if (event.type === "text") {
            update(exchangeId, (item) => ({
              ...item,
              answer: item.answer + event.text,
            }));
          } else if (event.type === "done") {
            update(exchangeId, (item) => ({
              ...item,
              status: event.truncated ? "truncated" : "done",
            }));
            setStatusText(
              event.truncated
                ? "答えが出ました。長くなったため、途中までです。"
                : "答えが出ました。"
            );
            finished = true;
          } else {
            fail(exchangeId, "stream");
            finished = true;
          }
        }
      }
      if (!finished) {
        fail(exchangeId, "stream");
      }
    } catch {
      if (controller.signal.aborted) {
        update(exchangeId, (item) => ({ ...item, status: "stopped" }));
        setStatusText("答えを止めました。");
      } else {
        fail(exchangeId, "network");
      }
    } finally {
      abortRef.current = null;
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !ready) {
      return;
    }
    void ask(question);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl（Mac は Command）と Enter で送る。Enter だけなら改行。
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function fillExample(example: string) {
    setQuestion(example);
    setFieldError(null);
    textareaRef.current?.focus();
  }

  // 画面の会話を消し、次の質問から別の会話にする（保存した会話は消えない）。
  function startNewConversation() {
    setExchanges([]);
    conversationIdRef.current = null;
    setStatusText(
      "画面の会話を消しました。次の質問から、新しい会話になります。"
    );
    setAlertText(null);
    textareaRef.current?.focus();
  }

  const describedBy = fieldError ? `${hintId} ${errorId}` : hintId;

  return (
    <section aria-labelledby="bill-chat-heading" className="space-y-4">
      <h2 id="bill-chat-heading" className="text-xl font-bold">
        この議案について AI に質問する
      </h2>
      <p className="leading-relaxed">
        上の解説を読んで分からなかったことを、AI に質問できます。AI
        は、このページの解説と、その出典の一覧をもとに答えます。
      </p>
      <details className="rounded-2xl border border-line-strong bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 font-bold text-primary">
          <MessageCircleQuestion aria-hidden="true" className="size-5" />
          AI チャットを開く
        </summary>
        <div className="space-y-5 border-t border-line p-4">
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
            <li>
              <strong>AI の答えは、まちがえることがあります。</strong>
              答えに付いた出典の番号から資料を開き、確かめてください。
            </li>
            <li>
              AI は、議案への賛否や、議員・会派・政党・知事への評価をしません。
            </li>
            <li>
              <strong>
                名前・住所・電話番号など、個人の情報は書かないでください。
              </strong>
            </li>
            <li>
              <strong>
                会話（質問と答え）は、答えの質を確かめるために
                {CHAT_RETENTION_DAYS}
                日間保存し、運営者が読むことがあります。
              </strong>
              公開はしません。
            </li>
            <li>
              質問と前の質問・答えは、答えを作るために AI
              の会社（Anthropic）に送ります（
              <Link href="/privacy#ai-chat" className={linkClass}>
                プライバシーポリシー
              </Link>
              ）。
            </li>
          </ul>

          {!ready && (
            <p className="rounded-xl bg-surface-muted p-3 text-sm">
              この欄は、画面の JavaScript が動いてから使えます。
            </p>
          )}

          {exchanges.length > 0 && (
            <ol aria-label="これまでの質問と答え" className="space-y-5">
              {exchanges.map((item) => (
                <li key={item.id} className="space-y-3">
                  <div className="ml-auto max-w-[90%] rounded-2xl bg-surface-muted px-4 py-3">
                    <p className="text-xs font-bold text-ink-muted">
                      あなたの質問
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {item.question}
                    </p>
                  </div>
                  <ChatAnswer
                    answer={item.answer}
                    sources={item.sources}
                    status={item.status}
                    failure={item.failure}
                  />
                </li>
              ))}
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

          <form
            // JavaScript が動かないまま送られても、質問が URL に載らないよう POST にする
            // （API は JSON でないものを断る）。送るボタンは、動くまで押せない。
            method="post"
            action={CHAT_ENDPOINT}
            noValidate
            onSubmit={handleSubmit}
            aria-busy={pending}
            className="space-y-3"
          >
            <fieldset className="space-y-2">
              <legend className="text-sm font-bold text-ink-muted">
                質問の例（押すと欄に入ります）
              </legend>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_QUESTIONS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    disabled={!ready}
                    onClick={() => fillExample(example)}
                    className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 py-1.5 text-sm text-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1">
              <label htmlFor={questionId} className="block font-bold">
                質問
              </label>
              <p id={hintId} className="text-sm text-ink-muted">
                {MAX_CHAT_QUESTION_LENGTH}文字まで。Ctrl（Mac は Command）と
                Enter でも送れます。前の質問と答えも、
                {MAX_CHAT_HISTORY_EXCHANGES}つまで一緒に送ります。
              </p>
              <textarea
                ref={textareaRef}
                id={questionId}
                name="question"
                rows={3}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_CHAT_QUESTION_LENGTH}
                disabled={!ready}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={describedBy}
                className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60"
              />
              <p id={errorId} className="text-sm text-danger empty:hidden">
                {fieldError}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!ready || pending}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-transparent bg-brand-gradient px-5 py-2 font-bold text-primary-ink disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send aria-hidden="true" className="size-4" />
                {pending ? "答えを作っています…" : "質問する"}
              </button>
              {pending && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-5 py-2 font-bold text-primary"
                >
                  <Square aria-hidden="true" className="size-4" />
                  止める
                </button>
              )}
              {!pending && exchanges.length > 0 && (
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface px-5 py-2 font-bold text-primary"
                >
                  <MessageCirclePlus aria-hidden="true" className="size-4" />
                  新しい会話にする
                </button>
              )}
            </div>
          </form>
        </div>
      </details>
    </section>
  );
}
