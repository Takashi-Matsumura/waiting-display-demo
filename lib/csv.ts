// データ出力(CSVエクスポート)用のCSV生成ロジック。Node依存を持たない純関数モジュールなので、
// API Route(app/api/export/*)から呼び出す。ライブラリは使わず手書きの軽量実装で済ませる。
import type { SlotRow, SlotStat, TicketRow } from "./db";

/** カンマ・ダブルクォート・改行(LF/CR)を含む値のみ二重引用符で囲み、内部の " は "" にエスケープする(RFC 4180)。 */
function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * ヘッダ行+データ行からCSV文字列を組み立てる。行終端はExcel(特にWindows)互換のCRLFとし、
 * 先頭にUTF-8のBOM(﻿)を付与してExcelで開いたときの文字化けを防ぐ。
 */
function buildCsv(header: string[], rows: string[][]): string {
  const lines = [header, ...rows].map((cols) => cols.map(escapeCsvField).join(","));
  const BOM = String.fromCharCode(0xfeff);
  return BOM + lines.join("\r\n") + "\r\n";
}

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/**
 * epoch ms を "YYYY/MM/DD HH:mm:ss" (JST固定)に整形する。null(未チェックイン等)は空文字。
 * サーバーのタイムゾーン設定に依存させないため Asia/Tokyo を明示している(イベントは日本ローカル運用のため)。
 */
function formatDateTime(ms: number | null): string {
  if (ms == null) return "";
  const parts = Object.fromEntries(
    DATE_TIME_FORMAT.formatToParts(new Date(ms)).map((p) => [p.type, p.value])
  );
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

const STATUS_LABELS: Record<TicketRow["status"], string> = {
  issued: "発行済み",
  checked_in: "チェックイン済み",
  void: "無効",
};

/** ダウンロードファイル名用の "YYYYMMDD_HHmmss" (JST)。 */
export function csvTimestamp(): string {
  const parts = Object.fromEntries(
    DATE_TIME_FORMAT.formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return `${parts.year}${parts.month}${parts.day}_${parts.hour}${parts.minute}${parts.second}`;
}

/**
 * 整理券の生データCSVを組み立てる。1整理券=1行。
 * 注意: issuedAt は「準備(レコード作成)」時刻であり、受付名を書き込む「発行」ステップでは更新されない
 * (lib/db.ts の createTicket 参照)。列名は要望通り「発行日時」とするが、実体はこの点に留意。
 */
export function buildTicketsCsv(tickets: TicketRow[], slots: SlotRow[]): string {
  const slotById = new Map(slots.map((s) => [s.id, s]));
  const header = [
    "整理番号",
    "受付名",
    "時間枠キー",
    "時間枠表示名",
    "ステータス",
    "発行日時",
    "チェックイン日時",
    "再発行日時",
  ];
  const rows = tickets.map((t) => {
    const slot = slotById.get(t.slotId);
    return [
      t.ticketNumber,
      t.name ?? "",
      slot?.key ?? "",
      slot?.label ?? "",
      STATUS_LABELS[t.status] ?? t.status,
      formatDateTime(t.issuedAt),
      formatDateTime(t.checkedInAt),
      formatDateTime(t.reissuedAt),
    ];
  });
  return buildCsv(header, rows);
}

/** 時間枠別サマリCSVを組み立てる。末尾に全時間枠合計の行を付与する。 */
export function buildSlotStatsCsv(stats: {
  slots: SlotStat[];
  totals: { capacity: number; issued: number; checkedIn: number; remaining: number };
}): string {
  const header = [
    "時間枠キー",
    "時間枠表示名",
    "開始時刻",
    "終了時刻",
    "定員",
    "発行数",
    "チェックイン数",
    "残数",
  ];
  const rows = stats.slots.map((s) => [
    s.key,
    s.label,
    s.startTime ?? "",
    s.endTime ?? "",
    String(s.capacity),
    String(s.issued),
    String(s.checkedIn),
    String(s.remaining),
  ]);
  rows.push([
    "",
    "合計",
    "",
    "",
    String(stats.totals.capacity),
    String(stats.totals.issued),
    String(stats.totals.checkedIn),
    String(stats.totals.remaining),
  ]);
  return buildCsv(header, rows);
}
