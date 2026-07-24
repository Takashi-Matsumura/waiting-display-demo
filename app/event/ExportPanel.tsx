/**
 * イベント準備〜チェックインで蓄積された生データをCSV(UTF-8・Excel対応)で出力するタブ。
 * NFC・保存状態を持たないため他パネルと違い props・hooks は不要。
 */
export default function ExportPanel() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-bold tracking-tight">データ出力</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          蓄積された整理券データをCSV(UTF-8・Excel対応)でダウンロードします。
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a
          href="/api/export/tickets"
          download
          className="rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium dark:border-white/15"
        >
          整理券データ(CSV)
        </a>
        <a
          href="/api/export/slots"
          download
          className="rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium dark:border-white/15"
        >
          時間枠サマリ(CSV)
        </a>
      </div>
    </div>
  );
}
