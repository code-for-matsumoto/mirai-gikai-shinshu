import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { SearchForm } from "#src/features/search/client/components/search-form.tsx";
import { ThemeDirectory } from "#src/features/themes/client/components/theme-list.tsx";
import type { Props } from "./index.server.ts";

export default function ThemesPage({ themes }: Props) {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "トップ", href: "/" }, { label: "テーマ" }]}
        />
        <h1 className="text-2xl font-bold sm:text-title">テーマから探す</h1>
        <p className="leading-relaxed">
          議案の番号や名前を知らなくても、関心のあることから議案を探せます。テーマは、このサイトの運営者が議案の内容を読んで付けています。県議会が決めた分類ではありません。
        </p>
      </div>
      {themes.length === 0 ? (
        <p>テーマを準備しています。</p>
      ) : (
        <ThemeDirectory themes={themes} />
      )}
      <SearchForm label="ことばで探す" />
    </div>
  );
}
