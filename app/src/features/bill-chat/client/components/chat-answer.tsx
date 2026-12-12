import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import {
  type ChatAnswerBlock,
  resolveChatLink,
  splitChatAnswer,
  splitChatLinks,
  toChatAnswerBlocks,
  toChatInlineSegments,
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

/** 出典の番号のリンクと、地の文。答えの文字は、文字のまま出す。 */
function CitedText({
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
          <span key={key} className="text-xs">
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
 * 答えの中のリンク。検索の結果にあったサイトと、このサイトの中のパスだけをリンクにし、
 * ほかは文字のまま出す（resolveChatLink）。外のサイトは新しいタブで開く（開いても会話が
 * 消えないように）。
 */
function AnswerLink({ text, href }: { text: string; href: string }) {
  const external = !href.startsWith("/");
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer nofollow" : undefined}
      className={`${linkClass} [overflow-wrap:anywhere]`}
    >
      {text}
      {external && (
        <>
          <span className="sr-only">（新しいタブで開きます）</span>
          <ExternalLink
            aria-hidden="true"
            className="ml-0.5 inline size-3.5 align-baseline"
          />
        </>
      )}
    </a>
  );
}

/** リンクと、出典の番号と、地の文。 */
function LinkedText({
  text,
  sources,
  allowedHosts,
}: {
  text: string;
  sources: readonly ChatSourceLink[];
  allowedHosts: ReadonlySet<string>;
}) {
  return (
    <>
      {splitChatLinks(text).map((segment, index) => {
        if (segment.type === "text") {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: 答えの文は、届いた順に増えるだけ
            <CitedText key={index} text={segment.text} sources={sources} />
          );
        }
        const href = resolveChatLink(segment.href, allowedHosts);
        return href ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: 答えの文は、届いた順に増えるだけ
          <AnswerLink key={index} text={segment.text} href={href} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: 答えの文は、届いた順に増えるだけ
          <span key={index}>{segment.text}</span>
        );
      })}
    </>
  );
}

/** 地の文。「**」で囲んだところを太字にする。 */
function AnswerText({
  text,
  sources,
  allowedHosts,
}: {
  text: string;
  sources: readonly ChatSourceLink[];
  allowedHosts: ReadonlySet<string>;
}) {
  return (
    <>
      {toChatInlineSegments(text).map((segment, index) =>
        segment.strong ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: 答えの文は、届いた順に増えるだけ
          <strong key={index} className="font-bold">
            <LinkedText
              text={segment.text}
              sources={sources}
              allowedHosts={allowedHosts}
            />
          </strong>
        ) : (
          <LinkedText
            // biome-ignore lint/suspicious/noArrayIndexKey: 答えの文は、届いた順に増えるだけ
            key={index}
            text={segment.text}
            sources={sources}
            allowedHosts={allowedHosts}
          />
        )
      )}
    </>
  );
}

function AnswerBlock({
  block,
  sources,
  allowedHosts,
}: {
  block: ChatAnswerBlock;
  sources: readonly ChatSourceLink[];
  allowedHosts: ReadonlySet<string>;
}) {
  switch (block.type) {
    case "heading":
      return (
        <p className="font-bold">
          <AnswerText
            text={block.text}
            sources={sources}
            allowedHosts={allowedHosts}
          />
        </p>
      );
    case "paragraph":
      return (
        <p className="whitespace-pre-wrap">
          <AnswerText
            text={block.text}
            sources={sources}
            allowedHosts={allowedHosts}
          />
        </p>
      );
    case "list": {
      const items = block.items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 届いた順に増えるだけ
        <li key={index} className="space-y-1">
          <AnswerText
            text={item.text}
            sources={sources}
            allowedHosts={allowedHosts}
          />
          {item.children.length > 0 && (
            <ul className="list-disc space-y-1 pl-5">
              {item.children.map((child, childIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 届いた順に増えるだけ
                <li key={childIndex}>
                  <AnswerText
                    text={child}
                    sources={sources}
                    allowedHosts={allowedHosts}
                  />
                </li>
              ))}
            </ul>
          )}
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start} className="list-decimal space-y-2 pl-5">
          {items}
        </ol>
      ) : (
        <ul className="list-disc space-y-1 pl-5">{items}</ul>
      );
    }
  }
}

/**
 * AI の答え1つ。本家と同じく、枠を付けずに地の文として出す。見出し・段落・箇条書き・
 * 太字だけを読み、文字として出す（HTML として読ませない）。
 * 答えに出典の番号は付けさせない（2026-12-12 に運営者が決めた）。番号が書かれたときだけ、
 * 番号をリンクにする。
 */
export function ChatAnswer({
  answer,
  sources,
  allowedHosts,
  status,
  searching,
  failure,
}: {
  answer: string;
  sources: readonly ChatSourceLink[];
  /** リンクにしてよいサイト（検索の結果と、出典の一覧にあったもの）。 */
  allowedHosts: ReadonlySet<string>;
  status: "streaming" | "done" | "truncated" | "stopped" | "failed";
  /** ウェブを検索している途中か。 */
  searching: boolean;
  failure: string | null;
}) {
  const thinking = status === "streaming" && (answer === "" || searching);
  return (
    <div className="space-y-3 text-sm leading-[1.8] font-medium">
      <p className="sr-only">AI の答え</p>
      {toChatAnswerBlocks(answer).map((block, index) => (
        <AnswerBlock
          // biome-ignore lint/suspicious/noArrayIndexKey: 答えのかたまりは、届いた順に増えるだけ
          key={index}
          block={block}
          sources={sources}
          allowedHosts={allowedHosts}
        />
      ))}
      {thinking && (
        <p className="text-ink-muted">
          {searching ? "ウェブで調べています…" : "考え中…"}
        </p>
      )}
      {status === "truncated" && (
        <p className="text-ink-muted">
          答えが長くなったため、途中までです。聞きたいことをしぼって、もう一度質問してください。
        </p>
      )}
      {status === "stopped" && (
        <p className="text-ink-muted">答えを途中で止めました。</p>
      )}
      {status === "failed" && failure && (
        <p className="text-danger">{failure}</p>
      )}
    </div>
  );
}
