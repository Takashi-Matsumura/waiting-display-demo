import { Fragment } from "react";
import type { SlotStat } from "@/app/hooks/useSlots";
import SlotCapacityBadges from "@/app/components/SlotCapacityBadges";

export interface SlotRowResult {
  slotId: number;
  text: string;
  kind: "ok" | "error" | "info";
}

/**
 * 時間枠一覧のテーブル。整理券発行時の確認用に、キー・時間・次番号など発行操作に
 * 直接関係しない列は省き、表示名・発行状況のみを表示する。
 * 「残」の数値だけでは各券が未準備/準備済み/発行済み/チェックイン済み/無効のどれかが
 * 区別できないため、定員全数の整理番号バッジ+色分け(SlotCapacityBadges)で代替する。
 * タグ識別はタグ自体の内容で決まり、どの行の発行かを事前に選ぶ必要が無いため、
 * 発行ボタンは行ごとではなくヘッダー行(列見出しの位置)に1つだけ置く。
 * rowResult は、直前の発行で実際に識別された時間枠の行にだけ結果を表示するために使う。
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
            <th className="px-4 py-3 font-medium">発行 / 定員</th>
            <th className="px-4 py-3 font-medium">整理券</th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={onIssue}
                disabled={issueDisabled}
                className="rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background disabled:opacity-40"
              >
                発行
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => {
            const rowMessage = rowResult?.slotId === slot.id ? rowResult : null;
            return (
              <Fragment key={slot.id}>
                <tr className="border-b border-black/5 last:border-0 dark:border-white/5">
                  <td className="px-4 py-2 font-medium">{slot.label}</td>
                  <td className="px-4 py-2">
                    {slot.issued} / {slot.capacity}
                  </td>
                  <td className="px-4 py-2">
                    <SlotCapacityBadges slotId={slot.id} capacity={slot.capacity} />
                  </td>
                  <td className="px-4 py-2" />
                </tr>
                {rowMessage && (
                  <tr className="border-b border-black/5 last:border-0 dark:border-white/5">
                    <td
                      colSpan={4}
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
