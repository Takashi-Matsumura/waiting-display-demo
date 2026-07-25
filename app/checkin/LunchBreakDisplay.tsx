"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_IMAGE_DURATION_MS, type PlaylistItem } from "@/lib/playlist";

interface LunchBreak {
  startTime: string;
  endTime: string;
}

/**
 * お昼休み中の全画面表示。ブースで開催しているプログラムの紹介動画・静止画スライドを
 * CMのように順番にループ再生しつつ、「ただいまお昼休み中」であることと受付再開時刻を案内する。
 *
 * - playlist が空でなければ、動画(自動再生・終了で次へ)と静止画スライド(表示時間経過で次へ)を
 *   順番に全画面表示する。各アイテムには任意でテロップ(caption)を画面下部に重ねられる。
 *   動画は autoPlay のため muted 必須。要素が1件のみの場合は互換のため単体ループ再生する。
 * - active=false の間(例: /checkin でお昼休み面が裏に隠れている間)は再生・自動送りを止める。
 * - playlist が空の場合はテキスト案内のみのフォールバック表示にする。
 */
export default function LunchBreakDisplay({
  lunchBreak,
  playlist,
  eventTitle,
  active = true,
}: {
  lunchBreak: LunchBreak | null;
  playlist: PlaylistItem[];
  eventTitle?: string;
  active?: boolean;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [index, setIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // setState をエフェクト本体で直接同期呼び出ししない(react-hooks/set-state-in-effect)ため、
    // 初回更新も setInterval と同じ「コールバック経由」の形にして setTimeout(0) 経由で行う。
    const update = () => setNow(new Date());
    const timer = setInterval(update, 1000);
    const initial = setTimeout(update, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(initial);
    };
  }, []);

  // /api/stats のポーリングのたびに playlist は新しい配列参照になるが、goNext・item の算出は
  // いずれも length(プリミティブ)や ?? フォールバックで安全に再計算されるため、playlist変化を
  // 検知して index をリセットするための専用エフェクトは不要(不要なエフェクトを増やさない)。
  const length = playlist.length;

  const goNext = useCallback(() => {
    setIndex((i) => (length ? (i + 1) % length : 0));
  }, [length]);

  const item = playlist[index] ?? playlist[0] ?? null;
  const isSingleItem = length === 1;

  // 動画の再生/一時停止を active に追従させる。key={item.id} により
  // アイテム切替時は要素ごと作り直されるため、ここでは主に active のオン/オフを扱う。
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (active) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [active, item?.id]);

  // 静止画スライドは表示時間の経過で次のアイテムへ自動的に進む。
  useEffect(() => {
    if (!active || !item || item.type !== "image") return;
    const duration = item.durationMs ?? DEFAULT_IMAGE_DURATION_MS;
    const timer = setTimeout(goNext, duration);
    return () => clearTimeout(timer);
  }, [active, item, goNext]);

  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_1fr_auto] justify-items-center gap-6 overflow-hidden text-center 2xl:gap-8">
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-3xl font-black tracking-tight 2xl:text-5xl">
          {eventTitle ? `${eventTitle} ` : ""}ただいまお昼休み中です
        </h1>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {lunchBreak && (
            <p className="text-lg text-zinc-300 2xl:text-2xl">
              {lunchBreak.startTime}〜{lunchBreak.endTime}（{lunchBreak.endTime}から受付を再開します）
            </p>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-4 py-1.5 text-sm font-medium text-amber-300 ring-1 ring-inset ring-amber-400/25 2xl:px-5 2xl:py-2 2xl:text-lg">
            お昼休み
          </span>
        </div>
      </div>

      {item ? (
        <div className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden">
          {item.type === "video" ? (
            item.src && (
              <video
                key={item.id}
                ref={videoRef}
                src={item.src}
                autoPlay
                muted
                loop={isSingleItem}
                playsInline
                onEnded={goNext}
                className="h-full w-full rounded-xl object-contain"
              />
            )
          ) : (
            <div key={item.id} className="flex h-full w-full items-center justify-center">
              {item.src && (
                // eslint-disable-next-line @next/next/no-img-element -- public/や外部URLの任意パスをそのまま表示するため next/image の最適化は不要。
                <img src={item.src} alt="" className="h-full w-full rounded-xl object-contain" />
              )}
              {(item.title || item.body) && (
                <div
                  className={
                    item.src
                      ? "glass-card absolute inset-x-0 top-6 mx-auto flex max-w-3xl flex-col gap-2 rounded-2xl p-8 text-zinc-100 2xl:max-w-4xl 2xl:p-10"
                      : "glass-card flex h-full w-full flex-col items-center justify-center gap-4 rounded-2xl p-8 text-center text-zinc-100 2xl:p-10"
                  }
                >
                  {item.title && <h2 className="text-2xl font-bold 2xl:text-4xl">{item.title}</h2>}
                  {item.body && <p className="text-lg text-zinc-300 2xl:text-2xl">{item.body}</p>}
                </div>
              )}
            </div>
          )}

          {item.caption && (
            <div className="marquee-track absolute inset-x-0 bottom-0 bg-black/60 py-3 text-lg font-medium text-white 2xl:py-4 2xl:text-2xl">
              <span
                key={item.id}
                className="marquee-text"
                style={{ animationDuration: `${Math.max(10, item.caption.length * 0.35)}s` }}
              >
                {item.caption}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-card flex w-full max-w-2xl flex-col gap-2 rounded-2xl p-8 text-zinc-300 2xl:max-w-3xl 2xl:p-10 2xl:text-xl">
          <p>ブースの紹介動画は準備中です。</p>
        </div>
      )}

      <footer className="text-sm text-zinc-500 2xl:text-lg">
        {now ? now.toLocaleTimeString("ja-JP") : ""}
      </footer>
    </div>
  );
}
