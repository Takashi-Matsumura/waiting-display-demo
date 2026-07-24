// お昼休み中に全画面再生する「動画・静止画スライドのプレイリスト」の型と正規化ロジック。
// Node依存を持たない純粋モジュールなので、サーバー(API Route・lib/db.ts)からも
// クライアント(app/event/VideoPanel.tsx・app/checkin/LunchBreakDisplay.tsx)からも import できる。

export type PlaylistItemType = "video" | "image";

export interface PlaylistItem {
  /** React key / 並べ替え用の安定ID。 */
  id: string;
  type: PlaylistItemType;
  /** 動画・画像のパス(public/ 配下、例: "/lunch-movie.mp4")または外部URL。純テキストの画像スライドは空文字を許容。 */
  src: string;
  /** 静止画スライドの見出し。 */
  title?: string;
  /** 静止画スライドの本文。 */
  body?: string;
  /** 再生中に画面下部へ重ねて表示するテロップ(字幕)。動画・画像どちらにも指定可能。 */
  caption?: string;
  /** 静止画スライドの表示時間(ミリ秒)。動画は onEnded で次に進むため未使用。 */
  durationMs?: number;
}

/** 静止画スライドの既定表示時間(ミリ秒)。 */
export const DEFAULT_IMAGE_DURATION_MS = 8000;

function genId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * 未検証の値(JSON.parse直後やAPIリクエストボディ)を安全な PlaylistItem[] に正規化する。
 * - 配列以外は空配列にする。
 * - 各要素はオブジェクトのみ通す。type は "video"/"image" 以外なら "video" に丸める。
 * - src/title/body/caption は文字列へcoerceし、空文字は undefined にする(src のみ空文字を保持)。
 * - durationMs は正の数値のみ採用する。
 * - id が無ければ生成する。
 * - src・title・body がすべて空の行(入力途中の空カード)は保存対象から除外する。
 */
export function normalizePlaylist(raw: unknown): PlaylistItem[] {
  if (!Array.isArray(raw)) return [];

  const items: PlaylistItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;

    const type: PlaylistItemType = record.type === "image" ? "image" : "video";
    const src = typeof record.src === "string" ? record.src.trim() : "";
    const title = toOptionalString(record.title);
    const body = toOptionalString(record.body);
    const caption = toOptionalString(record.caption);
    const durationMs =
      typeof record.durationMs === "number" && record.durationMs > 0 ? record.durationMs : undefined;
    const id = typeof record.id === "string" && record.id ? record.id : genId();

    if (!src && !title && !body) continue; // 空カードは保存しない

    items.push({ id, type, src, ...(title && { title }), ...(body && { body }), ...(caption && { caption }), ...(durationMs && { durationMs }) });
  }
  return items;
}

/** 旧・単一動画設定(lunch_video)を1要素のプレイリストへ変換する後方互換ヘルパー。 */
export function legacyVideoToPlaylist(video: string | null | undefined): PlaylistItem[] {
  return video ? [{ id: "legacy", type: "video", src: video }] : [];
}
