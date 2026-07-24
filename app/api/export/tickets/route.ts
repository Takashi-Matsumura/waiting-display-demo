import { listSlots, listTickets } from "@/lib/db";
import { buildTicketsCsv, csvTimestamp } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** 整理券の生データ(全件・1整理券=1行)をCSVでダウンロードさせる。 */
export async function GET() {
  const csv = buildTicketsCsv(listTickets(), listSlots());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tickets_${csvTimestamp()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
