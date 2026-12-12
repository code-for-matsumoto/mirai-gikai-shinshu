import { MessageCirclePlus, Send, Square, X } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { chatLinkHosts } from "../../shared/utils/chat-citations.ts";
import {
  buildChatMessages,
  type ChatExchange,
  chatQuestionSchema,
} from "../../shared/utils/chat-input.ts";
import { describeChatFailure } from "../../shared/utils/chat-labels.ts";
import {
  type ChatPage,
  parseChatPagePath,
} from "../../shared/utils/chat-page.ts";
import {
  CHAT_ENDPOINT,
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

/** 画面の下に浮かせる入力欄の id。フッターの下の余白を、これがあるときだけ足す。 */
export const SITE_CHAT_BAR_ID = "site-chat-bar";

/**
 * 幅の広い画面で、右に置く会話の欄の id。これがあるとき、本文とフッターを左に寄せる
 * （globals.css の html:has(#site-chat-panel)）。
 */
export const SITE_CHAT_PANEL_ID = "site-chat-panel";

/**
 * 会話を右の欄に常に出す画面の幅（Tailwind の lg と同じ）。本家と同じく、これより広い
 * 画面では、本文と AI チャットを2列に並べる（2026-12-12 に運営者が決めた）。
 * globals.css の @media と合わせる。
 */
const WIDE_SCREEN_QUERY = "(min-width: 64rem)";

/**
 * 質問の候補。押すとその場で送る（本家と同じ）。運営者が手を入れなくても答えられる
 * もの（このサイトの説明・県議会のしくみ・議案の情報）を2つずつにする
 * （2026-12-12 に運営者が決めた。「注目の議案」は運営者が選ばないと答えられないため外した）。
 */
const SUGGESTIONS: Record<ChatPage["kind"], readonly string[]> = {
  bill: ["この議案のポイントは？", "この議案はもう決まった？"],
  site: ["みらい議会＠長野県って何？", "県議会って何をするところ？"],
};

const INTRO: Record<ChatPage["kind"], string> = {
  bill: "この議案や、県議会のしくみ・言葉について、気になることを AI に質問してください。",
  site: "県議会や議案について、気になることを AI に質問してください。",
};

const PLACEHOLDER = "わからないことを AI に質問する";

/** 入力欄の下に、いつも出す注意の一文（本家と同じ文）。 */
const CHAT_ACCURACY_NOTE =
  "AIの回答は間違えることがあります。重要な情報はご確認ください。";

/** 下の端からこの距離（px）より近くにいれば、答えが伸びるのに合わせて下へ送る。 */
const STICK_TO_BOTTOM_THRESHOLD = 48;

type ExchangeStatus = "streaming" | "done" | "truncated" | "stopped" | "failed";

type Exchange = ChatExchange & {
  id: number;
  status: ExchangeStatus;
  sources: ChatSourceLink[];
  /** ウェブを検索している途中か（検索を始めてから、次の答えの文が届くまで）。 */
  searching: boolean;
  /** 検索の結果にあったページの URL（このサイトへのリンクだけをリンクにする）。 */
  links: string[];
  /** 答えられなかったときの知らせ（決まった文）。 */
  failure: string | null;
};

/** LLM のキーがあるか（GET /api/chat）。ページを移っても、読み込み直すまでは1回だけ聞く。 */
let availability: Promise<boolean> | null = null;

function checkAvailability(): Promise<boolean> {
  availability ??= fetch(CHAT_ENDPOINT, { credentials: "omit" })
    .then(async (response) =>
      response.ok
        ? ((await response.json()) as { available?: unknown }).available ===
          true
        : false
    )
    .catch(() => false);
  return availability;
}

/**
 * いまのページのパス。画面の JavaScript によるページの切り替えでも変わるよう、
 * 戻る・進むと、<head> の書き換え（ページごとのタイトル）を見て読み直す。
 */
function useCurrentPath(): string | null {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setPath(window.location.pathname);
    read();
    window.addEventListener("popstate", read);
    const observer = new MutationObserver(read);
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => {
      window.removeEventListener("popstate", read);
      observer.disconnect();
    };
  }, []);
  return path;
}

/**
 * 画面の幅がメディアクエリに合うか。この部品は画面の JavaScript が動いてから出るので、
 * サーバーでは false にする。
 */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

/** 下へスクロールしている間は小さく、上へ戻ると大きくする（本家と同じ）。 */
function useCompactOnScroll(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const current = window.scrollY;
      if (current > last && current > 0) {
        setCompact(true);
      } else if (current < last) {
        setCompact(false);
      }
      last = current;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return compact;
}

/**
 * AI チャット（#36）。本家と同じく、公開ページの画面の下に入力欄の形のボタンを浮かせ、
 * 押すと下から会話の画面（<dialog> の showModal）が開く（2026-12-12 に運営者が決めた）。
 * 幅の広い画面（lg 以上）では、本家と同じく、会話を画面の右の欄（<section>）に常に出し、
 * 本文と2列に並べる（入力欄のボタンとダイアログは出さない）。
 * 議案のページではその議案を、そのほかのページではサイト全体（このサイトの説明・
 * 注目の議案・用語集）を材料に答える（shared/utils/chat-page.ts）。
 *
 * - LLM のキーがないとき（GET /api/chat が available: false）と、管理画面・プレビュー・
 *   AI インタビューのページでは出さない
 * - 下へスクロールすると「AI に質問」だけの小さな形になり、上へ戻ると元に戻る
 * - 画面の会話は、この部品のメモリ（React の状態）にだけ持つ。localStorage・
 *   sessionStorage・Cookie に本文を入れない。ページを移ると、新しい会話にする（材料が
 *   変わるため。本家と同じ）
 * - サーバーは、質問と答えを CHAT_RETENTION_DAYS 日保存する（2026-12-11 に運営者が
 *   決めた）。会話の画面には注意書きを出さず、プライバシーポリシーと免責事項に書く
 *   （2026-12-12 に運営者が決めた。本家と同じ）
 * - 答えが伸びるのに合わせて、会話を下の端へ送る。読む人が上へ戻して読んでいる間は
 *   送らず、下の端の近くへ戻ると、また送る
 * - 答えは文字として出す（HTML として読ませない）。[出典N] は、サーバーが送った出典の
 *   一覧の URL にだけリンクする。答えの中の URL はリンクにしない
 * - ページはエッジキャッシュに載るので、利用者ごとの値を埋め込まない。匿名のセッションの
 *   Cookie は、最初に質問を送ったときに API が発行する
 * - 答えが流れている間は読み上げに出さず、出終わったら role="status" で知らせる
 *   （「答えが出ました。」などの知らせは、読み上げにだけ出す）
 */
export function SiteChat() {
  const id = useId();
  const questionId = `${id}-question`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const dialogTitleId = `${id}-dialog-title`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // 会話を下の端へ送り続けるか（読む人が上へ戻したら止める）。
  const stickRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const nextIdRef = useRef(1);
  const conversationIdRef = useRef<string | null>(null);
  const path = useCurrentPath();
  const compact = useCompactOnScroll();
  const wide = useMediaQuery(WIDE_SCREEN_QUERY);
  const [available, setAvailable] = useState(false);
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [pending, setPending] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [alertText, setAlertText] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const page = path === null ? null : parseChatPagePath(path);

  useEffect(() => {
    let active = true;
    void checkAvailability().then((value) => {
      if (active) {
        setAvailable(value);
      }
    });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  // ページを移ったら、画面の会話を閉じて新しい会話にする（材料がページごとに変わるため）。
  // biome-ignore lint/correctness/useExhaustiveDependencies: path が変わるたびに会話を始め直すため
  useEffect(() => {
    abortRef.current?.abort();
    dialogRef.current?.close();
    setExchanges([]);
    setQuestion("");
    setStatusText("");
    setAlertText(null);
    setFieldError(null);
    conversationIdRef.current = null;
  }, [path]);

  // 答えが伸びるたびに、下の端の近くにいれば、会話を下の端へ送る。
  // biome-ignore lint/correctness/useExhaustiveDependencies: exchanges が変わるたびに下へ送るため
  useEffect(() => {
    const element = scrollRef.current;
    if (element && stickRef.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [exchanges]);

  if (!available || page === null || path === null) {
    return null;
  }
  const pagePath = path;
  const kind = page.kind;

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
    // 新しく質問したら、答えを追って下の端へ送る。
    stickRef.current = true;
    setExchanges((items) => [
      ...items,
      {
        id: exchangeId,
        question: asked,
        answer: "",
        status: "streaming",
        sources: [],
        searching: false,
        links: [],
        failure: null,
      },
    ]);
    setQuestion("");
    setFieldError(null);
    setAlertText(null);
    setStatusText("答えを作っています。");
    setPending(true);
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
          } else if (event.type === "searching") {
            update(exchangeId, (item) => ({ ...item, searching: true }));
          } else if (event.type === "links") {
            update(exchangeId, (item) => ({
              ...item,
              links: [...item.links, ...event.urls],
            }));
          } else if (event.type === "text") {
            update(exchangeId, (item) => ({
              ...item,
              answer: item.answer + event.text,
              searching: false,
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
    if (pending) {
      return;
    }
    void ask(question);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return;
    }
    // Ctrl（Mac は Command）と Enter で送る。マウスのある画面では、Enter だけでも送り、
    // Shift と Enter で改行する（本家と同じ）。スマホでは Enter は改行。
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    if (event.ctrlKey || event.metaKey || (finePointer && !event.shiftKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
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

  // 閉じても会話は消えない（この部品の状態に残る）。Esc でも閉じ、閉じると開いた
  // ボタンにフォーカスが戻る（ブラウザの既定の動き）。
  function openChat() {
    dialogRef.current?.showModal();
    textareaRef.current?.focus();
  }

  const describedBy = fieldError ? `${hintId} ${errorId}` : hintId;

  const panel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 py-2 pr-2 pl-4">
        <h2 id={dialogTitleId} className="sr-only">
          AI に質問する
        </h2>
        {exchanges.length > 0 && !pending ? (
          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-primary hover:bg-surface-muted"
          >
            <MessageCirclePlus aria-hidden="true" className="size-4" />
            新しい会話にする
          </button>
        ) : (
          <span />
        )}
        {/* 右の欄（幅の広い画面）は閉じない（本家と同じ）。 */}
        {wide ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-surface-muted"
          >
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">閉じる</span>
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          const distance = scrollHeight - scrollTop - clientHeight;
          stickRef.current = distance < STICK_TO_BOTTOM_THRESHOLD;
        }}
        className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 pb-2"
      >
        <div className="space-y-3">
          <p className="text-sm leading-[1.8] font-bold">{INTRO[kind]}</p>
          <ul aria-label="質問の候補" className="flex flex-wrap gap-3">
            {SUGGESTIONS[kind].map((suggestion) => (
              <li key={suggestion}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void ask(suggestion)}
                  className="inline-flex min-h-8 items-center rounded-2xl border border-primary px-3 py-1 text-xs leading-[2] text-primary hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {suggestion}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {exchanges.length > 0 && (
          <ol aria-label="これまでの質問と答え" className="space-y-4">
            {exchanges.map((item) => (
              <li key={item.id} className="space-y-3">
                {/* 本家と同じく、質問は右寄せの淡い色の吹き出しにし、ラベルは読み上げにだけ出す。 */}
                <div className="ml-auto w-fit max-w-[85%] rounded-2xl bg-brand-soft-gradient px-4 py-1.5 text-sm leading-[2] font-medium">
                  <p className="sr-only">あなたの質問</p>
                  <p className="whitespace-pre-wrap break-words">
                    {item.question}
                  </p>
                </div>
                <ChatAnswer
                  answer={item.answer}
                  sources={item.sources}
                  allowedHosts={chatLinkHosts([
                    ...item.links,
                    ...item.sources.map((source) => source.href),
                  ])}
                  status={item.status}
                  searching={item.searching}
                  failure={item.failure}
                />
              </li>
            ))}
          </ol>
        )}

        {/* 読み上げで伝わるように、知らせる場所は最初から置いておき、中身だけを入れ替える。 */}
        <output className="sr-only">{statusText}</output>
        <div
          role="alert"
          className="rounded-xl border border-danger px-3 py-2 text-sm text-danger empty:hidden"
        >
          {alertText}
        </div>
      </div>

      <form
        // JavaScript が動かないまま送られても、質問が URL に載らないよう POST にする
        // （API は JSON でないものを断る）。この部品は、画面の JavaScript が動いてから出る。
        method="post"
        action={CHAT_ENDPOINT}
        noValidate
        onSubmit={handleSubmit}
        aria-busy={pending}
        className="px-6 pt-2 pb-4"
      >
        <div className="rounded-[2rem] bg-brand-gradient p-0.5">
          <div className="flex items-end gap-2.5 rounded-[2rem] bg-surface py-2 pr-2 pl-5">
            {/*
              iPhone の Safari は、16px より小さい入力欄にフォーカスすると画面を拡大する。
              拡大させないよう、文字は text-base（16px）にする（画面の拡大は禁止しない）。
            */}
            <label htmlFor={questionId} className="sr-only">
              AI への質問
            </label>
            <textarea
              ref={textareaRef}
              id={questionId}
              name="question"
              rows={1}
              value={question}
              placeholder={PLACEHOLDER}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MAX_CHAT_QUESTION_LENGTH}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={describedBy}
              className="field-sizing-content max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-base leading-normal font-medium [overflow-wrap:anywhere] placeholder:text-ink-muted focus:outline-none"
            />
            {pending ? (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  textareaRef.current?.focus();
                }}
                className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-primary"
              >
                <Square aria-hidden="true" className="size-4" />
                <span className="sr-only">答えを止める</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={question.trim() === ""}
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-primary-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send aria-hidden="true" className="size-5" />
                <span className="sr-only">送る</span>
              </button>
            )}
          </div>
        </div>
        <p id={hintId} className="sr-only">
          {MAX_CHAT_QUESTION_LENGTH}
          文字まで。前の質問と答えも一緒に送ります。
        </p>
        <p id={errorId} className="mt-1 text-sm text-danger empty:hidden">
          {fieldError}
        </p>
        {/* 本家と同じく、入力欄の下に小さく、いつも出しておく（2026-12-12 に運営者が決めた）。 */}
        <p className="mt-2 text-center text-xs text-ink-muted">
          {CHAT_ACCURACY_NOTE}
        </p>
      </form>
    </div>
  );

  // 幅の広い画面では、本家と同じく、会話を右下の欄に常に出す（本文とは別の補助の領域）。
  // 幅 450px・高さ 70dvh は本家と同じ。右の位置は globals.css で決める。
  if (wide) {
    return (
      <section
        id={SITE_CHAT_PANEL_ID}
        aria-labelledby={dialogTitleId}
        className="fixed bottom-4 z-30 flex h-[70dvh] w-[450px] flex-col overflow-hidden rounded-2xl bg-surface text-ink shadow-md"
      >
        {panel}
      </section>
    );
  }

  // スマホとタブレットの幅では、画面の下に入力欄を浮かせ、押すと下から会話の画面を開く。
  return (
    <>
      <div
        id={SITE_CHAT_BAR_ID}
        className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-6 md:bottom-8"
      >
        <div
          className={`pointer-events-auto flex rounded-full bg-brand-gradient p-0.5 shadow-lg transition-[flex-basis] duration-300 ease-in-out motion-reduce:transition-none ${
            compact ? "basis-32" : "basis-full"
          } max-w-md`}
        >
          <button
            ref={triggerRef}
            type="button"
            onClick={openChat}
            aria-haspopup="dialog"
            className={`flex w-full items-center gap-2.5 rounded-full bg-surface text-left hover:bg-surface-muted ${
              compact ? "h-9 justify-center px-4" : "h-14 justify-end pr-2 pl-6"
            }`}
          >
            <span
              className={`text-sm font-bold text-ink-muted ${
                compact ? "text-center" : "flex-1"
              }`}
            >
              {compact ? "AI に質問" : PLACEHOLDER}
            </span>
            {!compact && (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-primary-ink">
                <Send aria-hidden="true" className="size-5" />
              </span>
            )}
          </button>
        </div>
      </div>

      <dialog
        id="site-chat-dialog"
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        className="mx-auto mt-auto mb-0 h-[85dvh] max-h-none w-full max-w-3xl overscroll-contain rounded-t-2xl bg-surface p-0 text-ink shadow-lg backdrop:bg-ink/50"
      >
        {panel}
      </dialog>
    </>
  );
}
