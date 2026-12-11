import { Link } from "@void/react";

export default function NotFoundPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold sm:text-title">
        ページが見つかりません
      </h1>
      <p className="leading-relaxed">
        お探しのページは、移動したか、まだ公開していない可能性があります。
      </p>
      <ul className="list-disc space-y-1 pl-6">
        <li>
          <Link className="text-primary underline underline-offset-4" href="/">
            トップへ戻る
          </Link>
        </li>
        <li>
          <Link
            className="text-primary underline underline-offset-4"
            href="/sessions"
          >
            定例会・臨時会の一覧
          </Link>
        </li>
      </ul>
    </div>
  );
}
