import { PolicyLinkList } from "#src/features/site-policies/client/components/policy-link-list.tsx";
import {
  OPERATOR_NAME,
  REPOSITORY_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  UPSTREAM_REPOSITORY_URL,
  UPSTREAM_SITE_URL,
} from "#src/lib/site.ts";

export default function AboutPage() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-bold sm:text-title">このサイトについて</h1>
        <p>
          「{SITE_NAME}」は、{SITE_DESCRIPTION}
          現在は準備中で、議案の解説はまだ掲載していません。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">運営</h2>
        <p>市民団体 {OPERATOR_NAME} の有志が運営しています。</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">位置づけ</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>
            長野県・長野県議会の公式サイトではありません。正式な内容は、県と県議会が公開している資料を確かめてください。解説には出典へのリンクを付けます。
          </li>
          <li>
            政党チームみらいが運営しているものではありません。チームみらいが公開している国会版の
            <a className="text-primary underline" href={UPSTREAM_SITE_URL}>
              みらい議会
            </a>
            のソースコードを、ライセンスに従って改変して使っています。
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">方針と規約</h2>
        <p>
          解説の作り方と、このサイトを使うときの決まりごとは、次のページに書いています。
        </p>
        <PolicyLinkList />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">ソースコード</h2>
        <p>
          このサイトのソースコードは、AGPL-3.0 のライセンスで
          <a className="text-primary underline" href={REPOSITORY_URL}>
            GitHub に公開
          </a>
          しています。fork 元は
          <a className="text-primary underline" href={UPSTREAM_REPOSITORY_URL}>
            team-mirai/mirai-gikai
          </a>
          です。
        </p>
        <p>
          まちがいの指摘や提案は、GitHub の{" "}
          <a
            className="text-primary underline"
            href={`${REPOSITORY_URL}/issues`}
          >
            Issue
          </a>{" "}
          で受け付けています。セキュリティ上の問題は、公開の Issue ではなく、
          <a
            className="text-primary underline"
            href={`${REPOSITORY_URL}/security/policy`}
          >
            セキュリティポリシー
          </a>
          の手順で知らせてください。
        </p>
      </section>
    </div>
  );
}
