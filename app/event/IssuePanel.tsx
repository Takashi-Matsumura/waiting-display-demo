"use client";

import { useEffect, useRef, useState } from "react";
import SlotsTable, { type SlotRowResult } from "@/app/components/SlotsTable";
import NfcTapWaiting from "@/app/components/NfcTapWaiting";
import { useSlots } from "@/app/hooks/useSlots";
import type { TicketPayload } from "@/lib/payload";
import { buildReceptionUrl } from "@/lib/card-url";

interface Identified {
  ticketNumber: string;
  slotId: number | null;
  slotLabel: string | null;
  uid: string | null;
  alreadyIssued: boolean;
  existingName: string | null;
}

type Phase = "idle" | "identifying" | "identified" | "completing";

interface VerifyResult {
  uid: string;
  raw: string;
  payload: TicketPayload | null;
}

/**
 * 「整理券発行」タブ。事前準備画面と同じく、テーブルの「操作」列から発行ダイアログを開き、
 * タグの識別→受付名の入力→書き込みまでをダイアログ内で行う(以前は右側に常設フォームが
 * 分かれていたが、事前準備画面の「準備」ダイアログと見た目・操作感を揃えるため統合した)。
 * タグ識別はどのタグをかざしたかで決まり、どの行の「発行」を押しても同じダイアログが開く。
 * ダイアログを開いた時点でタグ識別を自動的に開始する(手動照会は不要な運用のため省略)。
 */
export default function IssuePanel({
  onBusyChange,
}: {
  onBusyChange?: (busy: boolean) => void;
}) {
  const { data: slotsData, mutate: mutateSlots, isLoading: slotsLoading } = useSlots();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [identified, setIdentified] = useState<Identified | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [rowResult, setRowResult] = useState<SlotRowResult | null>(null);
  const abortRef = useRef(false);

  // ---- 書き込み内容の確認(発行操作とは別の、DB照合なしの生読取) ----
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyReading, setVerifyReading] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const verifyAbortRef = useRef(false);

  const busy = dialogOpen || verifyOpen;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  function openDialog() {
    setDialogOpen(true);
    setIdentified(null);
    setName("");
    setMessage(null);
    setMessageIsError(false);
    void startIdentify();
  }

  function closeDialog() {
    setDialogOpen(false);
    setPhase("idle");
    setIdentified(null);
    setName("");
    setMessage(null);
  }

  async function startIdentify() {
    setMessage(null);
    abortRef.current = false;
    setPhase("identifying");
    try {
      const res = await fetch("/api/issue/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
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
    closeDialog();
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
        // 整理番号は "{時間枠キー}-{連番}" 形式(例: "1030-02")。キー自体にハイフンを
        // 含む可能性があるため、末尾のハイフン以降を連番として取り出す。
        const sequence = Number(
          identified.ticketNumber.slice(identified.ticketNumber.lastIndexOf("-") + 1)
        );
        const slot = slotsData?.slots.find((s) => s.id === identified.slotId);
        const position =
          slot && Number.isFinite(sequence) ? `（定員${slot.capacity}枚中 ${sequence}番目）` : "";
        setRowResult({
          slotId: identified.slotId,
          text: `発行しました: ${identified.ticketNumber}${position} / ${name.trim()}${data.wasNamed ? "（上書きしました）" : ""}`,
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

  function openVerify() {
    setVerifyOpen(true);
    setVerifyResult(null);
    setVerifyError(null);
    void startVerify();
  }

  function closeVerify() {
    setVerifyOpen(false);
    setVerifyReading(false);
    setVerifyResult(null);
    setVerifyError(null);
  }

  async function startVerify() {
    setVerifyError(null);
    verifyAbortRef.current = false;
    setVerifyReading(true);
    try {
      const res = await fetch("/api/issue/verify", { method: "POST" });
      const data = await res.json();
      if (verifyAbortRef.current) return;
      if (!res.ok || !data.success) {
        setVerifyError(data.error ?? "読み取りに失敗しました。");
        setVerifyReading(false);
        return;
      }
      setVerifyResult({ uid: data.uid, raw: data.raw, payload: data.payload });
      setVerifyReading(false);
    } catch {
      if (!verifyAbortRef.current) {
        setVerifyError("通信エラーが発生しました。");
        setVerifyReading(false);
      }
    }
  }

  async function handleCancelVerify() {
    verifyAbortRef.current = true;
    await fetch("/api/issue/verify", { method: "DELETE" });
    closeVerify();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">登録済みの時間枠</h2>
          <p className="text-xs text-zinc-500">
            「発行」から、タグの識別→受付名の入力→書き込みまでを行います。
            タグの内容で整理券が決まるため、どの時間枠のタグでも同じ手順になります。
          </p>
        </div>
        <button
          type="button"
          onClick={openVerify}
          disabled={busy}
          className="shrink-0 rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium disabled:opacity-40 dark:border-white/15"
        >
          書き込み内容を確認
        </button>
      </div>
      <SlotsTable
        slots={slotsData?.slots ?? []}
        isLoading={slotsLoading}
        onIssue={openDialog}
        issueDisabled={busy}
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
              <div className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold">ステップ1: タグを識別</h3>

                {message && (
                  <p
                    className={`text-sm ${messageIsError ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}
                  >
                    {message}
                  </p>
                )}

                {phase === "identifying" ? (
                  <NfcTapWaiting onCancel={handleCancelIdentify} cancelLabel="閉じる" />
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void startIdentify()}
                      className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-50"
                    >
                      タグを読み取る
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
              </div>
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

                {phase === "completing" ? (
                  <NfcTapWaiting
                    message="もう一度同じタグをかざしてください…"
                    onCancel={handleCancelComplete}
                  />
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-50"
                    >
                      書き込んで発行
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
          </div>
        </div>
      )}

      {verifyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <div className="flex flex-col gap-4">
              <h3 className="text-lg font-semibold">書き込み内容の確認</h3>
              <p className="text-xs text-zinc-500">
                タグをかざすと、DBとの照合を行わずに書き込まれている内容をそのまま表示します。
              </p>

              {verifyReading ? (
                <NfcTapWaiting onCancel={handleCancelVerify} cancelLabel="閉じる" />
              ) : (
                <>
                  {verifyError && (
                    <p className="text-sm text-red-600 dark:text-red-400">{verifyError}</p>
                  )}

                  {verifyResult && (
                    <div className="flex flex-col gap-2 rounded-md bg-zinc-100 p-3 text-sm dark:bg-zinc-800">
                      <p>
                        UID: <span className="font-mono">{verifyResult.uid}</span>
                      </p>
                      {verifyResult.payload ? (
                        <>
                          <p>
                            整理番号:{" "}
                            <span className="font-semibold">{verifyResult.payload.t}</span>
                          </p>
                          <p>
                            受付名:{" "}
                            <span className="font-semibold">
                              {verifyResult.payload.n || "(空欄)"}
                            </span>
                          </p>
                          <p>
                            時間枠キー:{" "}
                            <span className="font-semibold">{verifyResult.payload.s}</span>
                          </p>
                          <p className="break-all text-xs text-zinc-500">
                            受付情報URL: {buildReceptionUrl(verifyResult.payload)}
                          </p>
                        </>
                      ) : (
                        <p className="text-zinc-500">
                          有効な整理券データが見つかりませんでした
                          {verifyResult.raw
                            ? `(読み取れた内容: ${verifyResult.raw})`
                            : "(何も書き込まれていません)"}
                          。
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void startVerify()}
                      className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background"
                    >
                      {verifyResult || verifyError ? "もう一度読み取る" : "タグを読み取る"}
                    </button>
                    <button
                      type="button"
                      onClick={closeVerify}
                      className="w-fit rounded-full border border-black/15 px-5 py-2 text-sm dark:border-white/15"
                    >
                      閉じる
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
