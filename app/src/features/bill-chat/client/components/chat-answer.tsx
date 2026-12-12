import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import {
  splitChatAnswer,
  toChatAnswerBlocks,
} from "../../shared/utils/chat-citations.ts";
import type { ChatSourceLink } from "../../shared/utils/chat-stream.ts";

const linkClass = "text-primary underline underline-offset-4";

/** サイトの外へのリンクか（新しいタブで開くかを決める）。 */
function isExternal(href: string): boolean {
  return !href.startsWith("/");
}

/**
 * 出典へのリンク。画面の会話はこのページのメモリにだけあるので、外の資料は新しいタブで
 * 開く（開いても画面の会話が消えないように）。href はサーバーが送った出典の一覧のものだけ。
 */
function SourceAnchor({
  source,
  children,
}: {
  source: ChatSourceLink;
  children: ReactNode;
}) {
  return (
    <a
      href={source.href}
      target="_blank"
      rel="noopener noreferrer"
      className={linkClass}
    >
      {children}
      <span className="sr-only">（新しいタブで開きます）</span>
      {isExternal(source.href) && (
        <ExternalLink
          aria-hidden="true"
          className="ml-0.5 inline size-3.5 align-baseline"
        />
      )}
    </a>
  );
}

/** 地の文と、出典の番号のリンク。答えの文字は、文字のまま出す。 */
function AnswerText({
  text,
  sources,
}: {
  text: string;
  sources: readonly ChatSourceLink[];
}) {
  return (
    <>
      {splitChatAnswer(text).map((segment, index) => {
        const key = `${index}-${segment.type}`;
        if (segment.type === "text") {
          return <span key={key}>{segment.text}</span>;
        }
        return (
          <span key={key} className="text-sm">
            {segment.numbers.map((number) => {
              const source = sources.find((item) => item.number === number);
              return source ? (
                <SourceAnchor key={number} source={source}>
                  [出典{number}]
                  <span className="sr-only">（{source.label}）</span>
                </SourceAnchor>
              ) : (
                <span key={number}>[出典{number}]</span>
              );
            })}
          </span>
        );
      })}
    </>
  );
}

/**
 * AI の答え1つ。段落と箇条書きだけにして、文字として出す（HTML として読ませない）。
 * 答えに出典の番号は付けさせない（2026-12-12 に運営者が決めた）。番号が書かれたときだけ、
 * 番号をリンクにする。
 */
export function ChatAnswer({
  answer,
  sources,
  status,
  searching,
  failure,
}: {
  answer: string;
  sources: readonly ChatSourceLink[];
  status: "streaming" | "done" | "truncated" | "stopped" | "failed";
  /** ウェブを検索している途中か。 */
  searching: boolean;
  failure: string | null;
}) {
  const thinking = status === "streaming" && (answer === "" || searching);
  return (
    <div className="max-w-[95%] space-y-3 rounded-2xl border border-line bg-surface px-4 py-3">
      <p className="text-xs font-bold text-ink-muted">AI の答え</p>
      <div className="space-y-2 leading-relaxed">
        {toChatAnswerBlocks(answer).map((block, index) =>
          block.type === "paragraph" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: 答えの段落は、届いた順に増えるだけ
            <p key={index} className="whitespace-pre-wrap">
              <AnswerText text={block.text} sources={sources} />
            </p>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: 答えの段落は、届いた順に増えるだけ
            <ul key={index} className="list-disc space-y-1 pl-5">
              {block.items.map((item, itemIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 届いた順に増えるだけ
                <li key={itemIndex}>
                  <AnswerText text={item} sources={sources} />
                </li>
              ))}
            </ul>
          )
        )}
      </div>
      {thinking && (
        <p className="text-ink-muted motion-safe:animate-pulse">
          {searching ? "ウェブで調べています…" : "考え中…"}
        </p>
      )}
      {status === "truncated" && (
        <p className="text-sm text-ink-muted">
          答えが長くなったため、途中までです。聞きたいことをしぼって、もう一度質問してください。
        </p>
      )}
      {status === "stopped" && (
        <p className="text-sm text-ink-muted">答えを途中で止めました。</p>
      )}
      {status === "failed" && failure && (
        <p className="text-sm text-danger">{failure}</p>
      )}
    </div>
  );
}
