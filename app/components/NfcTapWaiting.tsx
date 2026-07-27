"use client";

import type { ReactNode } from "react";

/**
 * NFCタグのタップ待ち表示。準備・再発行・識別・発行の4箇所で見た目とキャンセル導線を
 * 共有するための単一コンポーネント(以前はJSXが個別にコピーされていた)。
 */
export default function NfcTapWaiting({
  message = "タグをかざしてください…",
  preview,
  onCancel,
  cancelLabel = "キャンセル",
}: {
  message?: string;
  preview?: ReactNode;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-black/15 py-8 dark:border-white/15">
      <span className="text-sm font-medium">{message}</span>
      {preview}
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full border border-black/15 px-4 py-2 text-sm dark:border-white/15"
      >
        {cancelLabel}
      </button>
    </div>
  );
}
