"use client";

import useSWR from "swr";
import { jsonFetcher } from "@/lib/fetcher";

interface TicketInfo {
  ticketNumber: string;
  name: string | null;
  status: "issued" | "checked_in" | "void";
  reissuedAt: number | null;
}

type BadgeState = "empty" | "prepared" | "issued" | "checked_in" | "void";

const BADGE_STYLE: Record<BadgeState, string> = {
  empty: "border border-dashed border-black/15 text-zinc-400 dark:border-white/15 dark:text-zinc-500",
  prepared:
    "border border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/40 dark:text-amber-300",
  issued:
    "border border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-900/50 dark:bg-sky-900/40 dark:text-sky-300",
  checked_in:
    "border border-green-300 bg-green-100 text-green-800 dark:border-green-900/50 dark:bg-green-900/40 dark:text-green-300",
  void: "border border-red-300 bg-red-100 text-red-700 line-through dark:border-red-900/50 dark:bg-red-900/40 dark:text-red-400",
};

const BADGE_LABEL: Record<BadgeState, string> = {
  empty: "未準備",
  prepared: "準備済み(未発行)",
  issued: "発行済み",
  checked_in: "チェックイン済み",
  void: "無効",
};

const POLL_INTERVAL_MS = 3000;

/**
 * 時間枠の定員ぶんの整理番号バッジを並べ、状態を色分けして一目で分かるようにする。
 * 「残」の数値だけでは各券が未準備/準備済み/発行済み/チェックイン済み/無効のどれかが
 * 区別できないため、定員全数のバッジ+色分けに置き換える。
 */
export default function SlotCapacityBadges({
  slotId,
  capacity,
}: {
  slotId: number;
  capacity: number;
}) {
  const { data } = useSWR<{ tickets: TicketInfo[] }>(
    `/api/slots/${slotId}/tickets`,
    jsonFetcher,
    { refreshInterval: POLL_INTERVAL_MS }
  );
  const tickets = data?.tickets ?? [];

  // 整理番号は "{時間枠キー}-{連番}" 形式。キー自体にハイフンを含む可能性があるため、
  // 末尾のハイフン以降を連番として取り出す。
  const bySequence = new Map<number, TicketInfo>();
  for (const ticket of tickets) {
    const seq = Number(ticket.ticketNumber.slice(ticket.ticketNumber.lastIndexOf("-") + 1));
    if (Number.isFinite(seq)) bySequence.set(seq, ticket);
  }

  return (
    <div className="flex flex-wrap gap-1">
      {Array.from({ length: capacity }, (_, i) => i + 1).map((seq) => {
        const ticket = bySequence.get(seq);
        const state: BadgeState = !ticket
          ? "empty"
          : ticket.status === "void"
            ? "void"
            : ticket.status === "checked_in"
              ? "checked_in"
              : ticket.name
                ? "issued"
                : "prepared";
        const label = String(seq).padStart(2, "0");
        const title = ticket
          ? `${ticket.ticketNumber} / ${BADGE_LABEL[state]}${ticket.name ? ` / ${ticket.name}` : ""}`
          : `${label} / ${BADGE_LABEL[state]}`;

        return (
          <span
            key={seq}
            title={title}
            className={`flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-medium ${BADGE_STYLE[state]}`}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}
