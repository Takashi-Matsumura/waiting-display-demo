import { getStats } from "@/lib/db";
import { buildSlotStatsCsv, csvTimestamp } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** 時間枠ごとの集計(定員・発行数・チェックイン数・残数)をCSVでダウンロードさせる。 */
export async function GET() {
  const csv = buildSlotStatsCsv(getStats());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="slots_${csvTimestamp()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
