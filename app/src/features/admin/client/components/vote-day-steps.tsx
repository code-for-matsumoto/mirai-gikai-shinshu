/**
 * 本会議の採決の日の手順。AGENTS.md の「採決の日の手順」と同じ内容にする。
 */
export function VoteDaySteps() {
  return (
    <section
      aria-labelledby="vote-day-heading"
      className="space-y-2 rounded border border-line bg-surface-muted p-4"
    >
      <h2 id="vote-day-heading" className="font-bold">
        本会議の採決の日の手順
      </h2>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>
          県議会サイトに議決結果が載ったら、「取り込み」の画面で「開会中の会期を読む」を押します（17時の定期実行を待ってもかまいません）。
        </li>
        <li>
          実行が「完了」になったら、「変更の候補」の画面を開きます。公開済みの議案の議決結果と議決日が、候補として並びます。
        </li>
        <li>
          いくつかの候補の「いまの値 →
          新しい値」と出典を見て、おかしくなければ、会期の「全部反映」を押します。
        </li>
        <li>
          反映できなかった候補（議案がすでに書き換わっていたもの）は残ります。議案を開いて確かめ、反映するか「反映しない」を選びます。
        </li>
        <li>
          下書きの議案（その日に新しく出た議案など）は、「議案」の画面で確かめてから公開します。
        </li>
      </ol>
    </section>
  );
}
