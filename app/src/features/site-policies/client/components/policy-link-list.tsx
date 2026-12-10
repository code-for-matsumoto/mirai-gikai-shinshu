import { Link } from "@void/react";
import { POLICY_DOCUMENTS } from "../../shared/data/policy-documents.ts";

/** 規約・方針のページへのリンクを、ページの説明と並べる。「このサイトについて」で使う。 */
export function PolicyLinkList() {
  return (
    <ul className="list-disc space-y-2 pl-6">
      {POLICY_DOCUMENTS.map((document) => (
        <li key={document.path}>
          <Link
            className="text-primary underline underline-offset-4"
            href={document.path}
          >
            {document.title}
          </Link>
          <span className="text-ink-muted"> — {document.summary}</span>
        </li>
      ))}
    </ul>
  );
}
