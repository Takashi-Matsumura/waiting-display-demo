import { Fragment } from "react";
import { formatTimeRange, type SlotStat } from "@/app/hooks/useSlots";

export interface SlotRowResult {
  slotId: number;
  text: string;
  kind: "ok" | "error" | "info";
}

/**
 * 時間枠一覧のテーブル。整理券発行時の確認用に、イベント準備画面の
 * 「登録済みの時間枠」テーブルと同じ列に加え、「操作」列から発行ダイアログを開ける
 * (事前準備画面の「準備」列と統一した見た目にするため)。
 * タグ識別はタグ自体の内容で決まるため、どの行の「発行」を押しても同じダイアログが開く。
 */
export default function SlotsTable({
  slots,
  isLoading,
  onIssue,
  issueDisabled,
  rowResult,
}: {
  slots: SlotStat[];
  isLoading?: boolean;
  onIssue: () => void;
  issueDisabled?: boolean;
  rowResult?: SlotRowResult | null;
}) {
  if (isLoading) {
    return <p className="text-sm text-zinc-500">読み込み中…</p>;
  }
  if (slots.length === 0) {
    return <p className="text-sm text-zinc-500">まだ時間枠がありません。</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-zinc-900">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-black/10 text-xs text-zinc-500 dark:border-white/10">
            <th className="px-4 py-3 font-medium">表示名</th>
            <th className="px-4 py-3 font-medium">キー</th>
            <th className="px-4 py-3 font-medium">時間</th>
            <th className="px-4 py-3 font-medium">発行 / 定員</th>
            <th className="px-4 py-3 font-medium">残</th>
            <th className="px-4 py-3 font-medium">次番号</th>
            <th className="px-4 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => {
            const suggested =
              slot.remaining > 0
                ? `${slot.key}-${String(slot.capacity - slot.remaining + 1).padStart(2, "0")}`
                : null;
            const rowMessage = rowResult?.slotId === slot.id ? rowResult : null;
            return (
              <Fragment key={slot.id}>
                <tr className="border-b border-black/5 last:border-0 dark:border-white/5">
                  <td className="px-4 py-2 font-medium">{slot.label}</td>
                  <td className="px-4 py-2 text-zinc-500">{slot.key}</td>
                  <td className="px-4 py-2 text-zinc-500">
                    {formatTimeRange(slot.startTime, slot.endTime)}
                  </td>
                  <td className="px-4 py-2">
                    {slot.issued} / {slot.capacity}
                  </td>
                  <td className="px-4 py-2">{slot.remaining}</td>
                  <td className="px-4 py-2 text-zinc-500">{suggested ?? "満員"}</td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={onIssue}
                      disabled={issueDisabled}
                      className="rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background disabled:opacity-40"
                    >
                      発行
                    </button>
                  </td>
                </tr>
                {rowMessage && (
                  <tr className="border-b border-black/5 last:border-0 dark:border-white/5">
                    <td
                      colSpan={7}
                      className={`px-4 pb-3 text-xs ${
                        rowMessage.kind === "error"
                          ? "text-red-600 dark:text-red-400"
                          : rowMessage.kind === "ok"
                            ? "text-green-700 dark:text-green-400"
                            : "text-zinc-500"
                      }`}
                    >
                      {rowMessage.text}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
