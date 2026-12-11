import { Link } from "@void/react";
import { ExternalLink } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  EXPLANATION_LEVELS,
  type ExplanationLevel,
} from "../../shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "../../shared/utils/explanation-labels.ts";
import type {
  ExplanationPanels,
  ExplanationView,
} from "../../shared/utils/explanation-panels.ts";
import { MarkdownContent } from "./markdown-content.tsx";

/*
 * 議案のページの解説。「ふつう」と「くわしく」の両方を HTML に入れておき、
 * ラジオボタンの選択で、CSS（:has(:checked)）で出し分ける。
 * - サーバーの出力は、読む人によって変わらない（Cookie を使わない）。キャッシュしたページでも切り替えられる
 * - 画面の JavaScript が動く前でも、動かなくても切り替えられる
 * - 選んでいないほうは display: none にするので、読み上げにも出ない
 */

const linkClass = "text-primary underline underline-offset-4";

function LevelSwitch() {
  return (
    <fieldset>
      <legend className="sr-only">解説の詳しさ</legend>
      <div className="inline-flex gap-1 rounded-full border border-line-strong bg-surface p-1">
        {EXPLANATION_LEVELS.map((level) => (
          <label
            key={level}
            className="inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-bold text-primary has-[:checked]:bg-brand-gradient has-[:checked]:text-primary-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
          >
            <input
              type="radio"
              name="explanation-level"
              id={`explanation-level-${level}`}
              value={level}
              defaultChecked={level === "standard"}
              className="sr-only"
            />
            {EXPLANATION_LEVEL_LABELS[level]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SourceList({ view }: { view: ExplanationView }) {
  if (view.sources.length === 0) {
    return null;
  }
  const headingId = `explanation-${view.level}-sources`;
  return (
    <div className="space-y-2">
      <h4 id={headingId} className="font-bold">
        この解説の出典
      </h4>
      <ul className="list-disc space-y-2 pl-6 leading-relaxed">
        {view.sources.map((source, index) => (
          // 出典の並びは版ごとに決まっていて、変わらない。
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びは固定
          <li key={index}>
            <a href={source.url} className={linkClass}>
              {source.title}
            </a>
            （{source.publisher}。{formatJapaneseDate(source.checkedOn)}
            に確認）
            {source.pageUrl && (
              <>
                {" "}
                <a
                  href={source.pageUrl}
                  className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
                >
                  資料が載っているページ
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function OriginNote({ view }: { view: ExplanationView }) {
  return (
    <p className="rounded-xl bg-surface-muted p-4 text-sm leading-relaxed">
      {view.origin === "ai_draft"
        ? "この解説は、AI が県・県議会の資料をもとに下書きし、運営者が出典と照らし合わせて確かめ、直したものです。"
        : "この解説は、運営者が県・県議会の資料をもとに書き、確かめたものです。"}
      <Link href="/editorial-policy" className={linkClass}>
        編集方針（AI の使い方）
      </Link>
    </p>
  );
}

function ExplanationBody({ view }: { view: ExplanationView }) {
  const headingId = `explanation-${view.level}-headline`;
  return (
    <article aria-labelledby={headingId} className="space-y-5">
      <h3 id={headingId} className="text-xl leading-snug font-bold">
        {view.headline}
      </h3>
      <p className="border-l-4 border-primary pl-3 leading-relaxed font-bold">
        {view.summary}
      </p>
      <MarkdownContent blocks={view.blocks} />
      <SourceList view={view} />
      <OriginNote view={view} />
      {view.publishedOn && (
        <p className="text-sm text-ink-muted">
          解説の公開日: {formatJapaneseDate(view.publishedOn)}
          {view.updatedOn && `・更新日: ${formatJapaneseDate(view.updatedOn)}`}
        </p>
      )}
    </article>
  );
}

const MISSING_MESSAGES: Record<ExplanationLevel, string> = {
  standard:
    "「ふつう」の解説は、まだありません。「くわしく」を選ぶと、くわしい解説を読めます。",
  detailed:
    "「くわしく」の解説は、まだありません。閉会のあとに足すことがあります。それまでは「ふつう」の解説と、下の出典をご覧ください。",
};

function Panel({
  level,
  view,
}: {
  level: ExplanationLevel;
  view: ExplanationView | null;
}) {
  // 「くわしく」を選んだときだけ、くわしい解説を出し、ふつうの解説を隠す。
  const visibility =
    level === "standard"
      ? "group-has-[#explanation-level-detailed:checked]/explanation:hidden"
      : "hidden group-has-[#explanation-level-detailed:checked]/explanation:block";
  return (
    <div data-explanation-level={level} className={visibility}>
      {view ? (
        <ExplanationBody view={view} />
      ) : (
        <p className="rounded-xl bg-surface-muted p-4 leading-relaxed">
          {MISSING_MESSAGES[level]}
        </p>
      )}
    </div>
  );
}

/** 議案のページの解説。ふつう・くわしくを切り替えられる。 */
export function BillExplanationSection({
  panels,
}: {
  panels: ExplanationPanels;
}) {
  return (
    <section
      aria-labelledby="bill-explanation-heading"
      className="group/explanation space-y-5 rounded-2xl bg-surface p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="bill-explanation-heading" className="text-xl font-bold">
          解説
        </h2>
        <LevelSwitch />
      </div>
      {EXPLANATION_LEVELS.map((level) => (
        <Panel key={level} level={level} view={panels[level]} />
      ))}
    </section>
  );
}
