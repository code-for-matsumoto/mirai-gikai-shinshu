import { Link } from "@void/react";
import {
  isExternalHref,
  type RichText,
  type RichTextLink,
} from "#src/lib/rich-text.ts";

const linkClass = "text-primary underline underline-offset-4";

/** RichText（リンクを含められる文）を表示する。 */
export function RichTextContent({ text }: { text: RichText }) {
  if (typeof text === "string") {
    return <>{text}</>;
  }
  return (
    <>
      {text.map((part, index) => (
        // 文の中の並びは変わらないので、位置をキーにしてよい。
        // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
        <RichTextPart key={index} part={part} />
      ))}
    </>
  );
}

function RichTextPart({ part }: { part: string | RichTextLink }) {
  if (typeof part === "string") {
    return <>{part}</>;
  }
  // サイトの外へは a で、サイトの中へは Link で移る。
  if (isExternalHref(part.href)) {
    return (
      <a className={linkClass} href={part.href}>
        {part.text}
      </a>
    );
  }
  return (
    <Link className={linkClass} href={part.href}>
      {part.text}
    </Link>
  );
}
