"use client";

import { useRef, useState } from "react";
import useSWR from "swr";
import { jsonFetcher } from "@/lib/fetcher";
import { DEFAULT_IMAGE_DURATION_MS, type PlaylistItem, type PlaylistItemType } from "@/lib/playlist";

interface SettingsResponse {
  lunchPlaylist: PlaylistItem[];
}

function genId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * 動画・画像ファイルのドラッグ＆ドロップ／選択アップロード、またはパス・URLの直接入力に
 * 対応した src 入力欄。アップロードしたファイルは public/uploads/ に保存される
 * (.gitignore 対象のためGitにはコミットされない)。
 */
function MediaSourceField({
  type,
  value,
  onChange,
}: {
  type: PlaylistItemType;
  value: string;
  onChange: (src: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function uploadFile(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? "アップロードに失敗しました。");
        return;
      }
      onChange(data.path);
    } catch {
      setUploadError("通信エラーが発生しました。");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) uploadFile(file);
      }}
      className={`flex flex-col gap-2 rounded-md border-2 border-dashed p-2 transition-colors ${
        dragOver ? "border-sky-400 bg-sky-400/5" : "border-transparent"
      }`}
    >
      <div className="flex gap-2">
        <input
          type="text"
          className="flex-1 rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
          placeholder={type === "video" ? "例: /lunch-movie.mp4" : "例: /slide1.png"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="shrink-0 rounded-md border border-black/15 px-3 py-2 text-xs disabled:opacity-50 dark:border-white/15"
        >
          {uploading ? "アップロード中…" : "ファイルを選択"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={
            type === "video"
              ? "video/mp4,video/webm,video/quicktime,video/ogg"
              : "image/png,image/jpeg,image/gif,image/webp"
          }
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadFile(file);
            e.target.value = "";
          }}
        />
      </div>
      <p className="text-[11px] text-zinc-500">
        ここにファイルをドラッグ＆ドロップ、または「ファイルを選択」でアップロードできます(サーバー内に保存され、Gitにはコミットされません)。パス/外部URLの直接入力も可能です。
      </p>
      {uploadError && <p className="text-xs text-red-600 dark:text-red-400">{uploadError}</p>}
    </div>
  );
}

/**
 * プレイリスト項目のサムネイル本体。画像はそのまま縮小表示し、動画は先頭付近のフレームを
 * 静止表示する(#t=0.5 のメディアフラグメントで再生位置を指定、JS側でのフレーム抽出は不要)。
 * src未設定(本文のみの画像スライド等)の場合は何も描画しない(枠は呼び出し側が用意する)。
 * 枠のサイズは呼び出し側(動画=カード高さいっぱい、画像スライド=動画と同じ固定サイズ)で
 * 制御するため、ここでは幅高さいっぱいに広がるだけの見た目のみを持つ。
 */
function PlaylistThumbnail({ type, src }: { type: PlaylistItemType; src: string }) {
  if (!src) return null;

  if (type === "video") {
    return (
      <video
        key={src}
        src={`${src}#t=0.5`}
        muted
        playsInline
        preload="metadata"
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-full w-full object-cover" />
  );
}

/**
 * お昼休み中に受付ディスプレイ(/checkin)・お昼休み画面(/lunch)で全画面再生する
 * プレイリスト(動画・静止画スライド)を管理するタブ。
 *
 * 動画・画像とも、ドラッグ＆ドロップ／ファイル選択でのアップロード(public/uploads/へ保存、
 * Gitにはコミットされない)か、public/ に置いたファイル名(例: /lunch-movie.mp4)・外部URLの
 * テキスト入力で登録できる。上へ/下へボタンで並べ替え、各アイテムには再生中に画面下部へ
 * 重ねるテロップ(caption)を設定できる。静止画のみタイトル・本文・表示時間(秒)を追加設定できる。
 */
export default function VideoPanel() {
  const { data, mutate } = useSWR<SettingsResponse>("/api/settings", jsonFetcher);
  const [draft, setDraft] = useState<PlaylistItem[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const items = draft ?? data?.lunchPlaylist ?? [];

  function setItems(next: PlaylistItem[]) {
    setDraft(next);
    setSaved(false);
  }

  function addItem(type: PlaylistItemType) {
    setItems([
      ...items,
      {
        id: genId(),
        type,
        src: "",
        ...(type === "image" ? { durationMs: DEFAULT_IMAGE_DURATION_MS } : {}),
      },
    ]);
  }

  function updateItem(id: string, patch: Partial<PlaylistItem>) {
    setItems(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeItem(id: string) {
    setItems(items.filter((it) => it.id !== id));
  }

  function moveItem(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = items.slice();
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
  }

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lunchPlaylist: items }),
      });
      await mutate();
      setDraft(null);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-bold tracking-tight">お昼休みプレイリスト</h2>
      </div>

      <div className="flex flex-col gap-4">
        {items.length === 0 && (
          <p className="rounded-xl border border-dashed border-black/15 p-6 text-sm text-zinc-500 dark:border-white/15">
            まだプレイリストにアイテムがありません。下のボタンから動画または画像スライドを追加してください。
          </p>
        )}

        {items.map((item, index) => (
          <div
            key={item.id}
            className="flex gap-4 rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900"
          >
            <div className="flex flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {index + 1}
                  </span>
                  <select
                    value={item.type}
                    onChange={(e) =>
                      updateItem(item.id, {
                        type: e.target.value as PlaylistItemType,
                        ...(e.target.value === "image" && item.durationMs === undefined
                          ? { durationMs: DEFAULT_IMAGE_DURATION_MS }
                          : {}),
                      })
                    }
                    className="rounded-md border border-black/15 px-2 py-1 text-sm dark:border-white/15 dark:bg-black"
                  >
                    <option value="video">動画</option>
                    <option value="image">画像スライド</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => moveItem(index, -1)}
                    disabled={index === 0}
                    className="rounded-full border border-black/15 px-2 py-1 text-xs disabled:opacity-30 dark:border-white/15"
                    title="上へ"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(index, 1)}
                    disabled={index === items.length - 1}
                    className="rounded-full border border-black/15 px-2 py-1 text-xs disabled:opacity-30 dark:border-white/15"
                    title="下へ"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="rounded-full border border-red-300 px-3 py-1 text-xs text-red-600 dark:border-red-900 dark:text-red-400"
                  >
                    削除
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1 text-xs">
                {item.type === "video" ? "動画ファイル/URL" : "画像ファイル/URL（任意）"}
                <MediaSourceField
                  type={item.type}
                  value={item.src}
                  onChange={(src) => updateItem(item.id, { src })}
                />
              </div>

              {item.type === "image" ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="flex flex-col gap-1 text-xs">
                      タイトル
                      <input
                        type="text"
                        className="w-full rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                        placeholder="例: ブース紹介"
                        value={item.title ?? ""}
                        onChange={(e) => updateItem(item.id, { title: e.target.value })}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      表示時間（秒）
                      <input
                        type="number"
                        min={1}
                        className="w-full rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                        value={Math.round((item.durationMs ?? DEFAULT_IMAGE_DURATION_MS) / 1000)}
                        onChange={(e) => {
                          const seconds = Number(e.target.value);
                          if (Number.isFinite(seconds) && seconds > 0) {
                            updateItem(item.id, { durationMs: seconds * 1000 });
                          }
                        }}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs">
                      テロップ（再生中に画面下部へ表示、任意）
                      <input
                        type="text"
                        className="w-full rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                        placeholder="例: カードプログラミング体験は13:30から再開します"
                        value={item.caption ?? ""}
                        onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1 text-xs">
                    本文
                    <textarea
                      className="min-h-[60px] rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                      placeholder="スライドの説明文"
                      value={item.body ?? ""}
                      onChange={(e) => updateItem(item.id, { body: e.target.value })}
                    />
                  </label>
                </>
              ) : (
                <label className="flex flex-col gap-1 text-xs">
                  テロップ（再生中に画面下部へ表示、任意）
                  <input
                    type="text"
                    className="rounded-md border border-black/15 px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
                    placeholder="例: カードプログラミング体験は13:30から再開します"
                    value={item.caption ?? ""}
                    onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                  />
                </label>
              )}
            </div>

            <div
              className={`shrink-0 overflow-hidden rounded-md border border-black/10 bg-zinc-100 dark:border-white/10 dark:bg-zinc-800 ${
                item.type === "video" ? "w-40 self-stretch" : "h-64 w-40 self-start"
              }`}
            >
              <PlaylistThumbnail type={item.type} src={item.src} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => addItem("video")}
          className="rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium dark:border-white/15"
        >
          + 動画を追加
        </button>
        <button
          type="button"
          onClick={() => addItem("image")}
          className="rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium dark:border-white/15"
        >
          + 画像スライドを追加
        </button>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-fit rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          保存
        </button>
        {saved && <span className="text-sm text-green-700 dark:text-green-400">保存しました</span>}
      </div>
    </div>
  );
}
