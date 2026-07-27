"use client";

import { useEffect, useRef, useState } from "react";
import SlotsTable, { type SlotRowResult } from "@/app/components/SlotsTable";
import NfcTapWaiting from "@/app/components/NfcTapWaiting";
import { useSlots } from "@/app/hooks/useSlots";

interface Identified {
  ticketNumber: string;
  slotId: number | null;
  slotLabel: string | null;
  uid: string | null;
  alreadyIssued: boolean;
  existingName: string | null;
}

type Phase = "idle" | "identifying" | "identified" | "completing";

/**
 * 「整理券発行」タブ。事前準備画面と同じく、テーブルの「操作」列から発行ダイアログを開き、
 * タグの識別→受付名の入力→書き込みまでをダイアログ内で行う(以前は右側に常設フォームが
 * 分かれていたが、事前準備画面の「準備」ダイアログと見た目・操作感を揃えるため統合した)。
 * タグ識別はどのタグをかざしたかで決まり、どの行の「発行」を押しても同じダイアログが開く。
 */
export default function IssuePanel({
  onBusyChange,
}: {
  onBusyChange?: (busy: boolean) => void;
}) {
  const { data: slotsData, mutate: mutateSlots, isLoading: slotsLoading } = useSlots();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [manual, setManual] = useState(false);
  const [manualTicketNumber, setManualTicketNumber] = useState("");
  const [identified, setIdentified] = useState<Identified | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [rowResult, setRowResult] = useState<SlotRowResult | null>(null);
  const abortRef = useRef(false);

  useEffect(() => {
    onBusyChange?.(dialogOpen);
  }, [dialogOpen, onBusyChange]);

  function openDialog() {
    setDialogOpen(true);
    setPhase("idle");
    setManual(false);
    setManualTicketNumber("");
    setIdentified(null);
    setName("");
    setMessage(null);
    setMessageIsError(false);
  }

  function closeDialog() {
    setDialogOpen(false);
    setPhase("idle");
    setIdentified(null);
    setName("");
    setMessage(null);
  }

  async function handleIdentify(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (manual && !manualTicketNumber.trim()) {
      setMessage("整理番号を入力してください。");
      setMessageIsError(true);
      return;
    }

    abortRef.current = false;
    setPhase("identifying");
    try {
      const res = await fetch("/api/issue/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          manual ? { manual: true, ticketNumber: manualTicketNumber.trim() } : {}
        ),
      });
      const data = await res.json();
      if (abortRef.current) return;
      if (!res.ok || !data.success) {
        setMessage(data.error ?? "識別に失敗しました。");
        setMessageIsError(true);
        setPhase("idle");
        return;
      }
      setIdentified({
        ticketNumber: data.ticketNumber,
        slotId: data.slotId ?? null,
        slotLabel: data.slotLabel,
        uid: data.uid,
        alreadyIssued: data.alreadyIssued,
        existingName: data.existingName,
      });
      setName(data.existingName ?? "");
      if (data.alreadyIssued) {
        setMessage(`この整理券には既に受付名「${data.existingName}」が登録済みです。上書きできます。`);
        setMessageIsError(false);
      }
      setPhase("identified");
    } catch {
      if (!abortRef.current) {
        setMessage("通信エラーが発生しました。");
        setMessageIsError(true);
        setPhase("idle");
      }
    }
  }

  async function handleCancelIdentify() {
    abortRef.current = true;
    await fetch("/api/issue/identify", { method: "DELETE" });
    setPhase("idle");
    setMessage("識別をキャンセルしました。");
    setMessageIsError(false);
  }

  function handleBack() {
    setIdentified(null);
    setName("");
    setMessage(null);
    setPhase("idle");
  }

  async function handleComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!identified) return;
    setMessage(null);
    if (!name.trim()) {
      setMessage("受付名を入力してください。");
      setMessageIsError(true);
      return;
    }

    abortRef.current = false;
    setPhase("completing");
    try {
      const res = await fetch("/api/issue/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketNumber: identified.ticketNumber,
          name: name.trim(),
          expectedUid: identified.uid ?? undefined,
          manual,
        }),
      });
      const data = await res.json();
      if (abortRef.current) return;
      if (!res.ok || !data.success) {
        setMessage(data.error ?? "発行に失敗しました。");
        setMessageIsError(true);
        setPhase("identified");
        return;
      }
      if (identified.slotId !== null) {
        setRowResult({
          slotId: identified.slotId,
          text: `発行しました: ${identified.ticketNumber} / ${name.trim()}${data.wasNamed ? "（上書きしました）" : ""}`,
          kind: "ok",
        });
      }
      await mutateSlots();
      closeDialog();
    } catch {
      if (!abortRef.current) {
        setMessage("通信エラーが発生しました。");
        setMessageIsError(true);
        setPhase("identified");
      }
    }
  }

  async function handleCancelComplete() {
    abortRef.current = true;
    await fetch("/api/issue/complete", { method: "DELETE" });
    setPhase("identified");
    setMessage("書込をキャンセルしました。");
    setMessageIsError(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">登録済みの時間枠</h2>
      <p className="text-xs text-zinc-500">
        「操作」列の「発行」から、タグの識別→受付名の入力→書き込みまでを行います。
        タグの内容で整理券が決まるため、どの行から始めても同じ手順になります。
      </p>
      <SlotsTable
        slots={slotsData?.slots ?? []}
        isLoading={slotsLoading}
        onIssue={openDialog}
        issueDisabled={dialogOpen}
        rowResult={rowResult}
      />

      {dialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            {(phase === "idle" || phase === "identifying") && (
              <form onSubmit={handleIdentify} className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold">ステップ1: タグを識別</h3>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={manual}
                    onChange={(e) => setManual(e.target.checked)}
                    disabled={phase === "identifying"}
                  />
                  手動照会（NFC読取を行わず整理番号を直接入力する。検証用）
                </label>
                {manual && (
                  <label className="flex flex-col gap-1 text-sm">
                    整理番号
                    <input
                      className="rounded-md border border-black/15 px-3 py-2 dark:border-white/15 dark:bg-black"
                      placeholder="A-001"
                      value={manualTicketNumber}
                      onChange={(e) => setManualTicketNumber(e.target.value)}
                      disabled={phase === "identifying"}
                    />
                  </label>
                )}

                {message && (
                  <p
                    className={`text-sm ${messageIsError ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}
                  >
                    {message}
                  </p>
                )}

                {phase === "identifying" && !manual ? (
                  <NfcTapWaiting onCancel={handleCancelIdentify} />
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={phase === "identifying"}
                      className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-50"
                    >
                      {manual ? "照会する" : "タグを読み取る"}
                    </button>
                    <button
                      type="button"
                      onClick={closeDialog}
                      className="w-fit rounded-full border border-black/15 px-5 py-2 text-sm dark:border-white/15"
                    >
                      閉じる
                    </button>
                  </div>
                )}
              </form>
            )}

            {(phase === "identified" || phase === "completing") && identified && (
              <form onSubmit={handleComplete} className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold">ステップ2: 受付名を入力して発行</h3>
                <div className="rounded-md bg-zinc-100 p-3 text-sm dark:bg-zinc-800">
                  <p>
                    整理番号: <span className="font-semibold">{identified.ticketNumber}</span>
                  </p>
                  <p>
                    時間枠: <span className="font-semibold">{identified.slotLabel ?? "-"}</span>
                  </p>
                </div>
                <label className="flex flex-col gap-1 text-sm">
                  受付名
                  <input
                    className="rounded-md border border-black/15 px-3 py-2 dark:border-white/15 dark:bg-black"
                    placeholder="山田太郎"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={phase === "completing"}
                  />
                </label>

                {message && (
                  <p
                    className={`text-sm ${messageIsError ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}
                  >
                    {message}
                  </p>
                )}

                {phase === "completing" && !manual ? (
                  <NfcTapWaiting
                    message="もう一度同じタグをかざしてください…"
                    onCancel={handleCancelComplete}
                  />
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={phase === "completing"}
                      className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-50"
                    >
                      {manual ? "発行する" : "書き込んで発行"}
                    </button>
                    <button
                      type="button"
                      onClick={handleBack}
                      disabled={phase === "completing"}
                      className="w-fit rounded-full border border-black/15 px-5 py-2 text-sm dark:border-white/15"
                    >
                      戻る
                    </button>
                    <button
                      type="button"
                      onClick={closeDialog}
                      disabled={phase === "completing"}
                      className="w-fit rounded-full border border-black/15 px-5 py-2 text-sm dark:border-white/15"
                    >
                      閉じる
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
