import { NextResponse, type NextRequest } from "next/server";
import { buildOrderHistoryWorkbook } from "@/app/lib/sales-report-excel";
import { listMyOrders } from "../data";
import { parseHistoryFilters, type HistoryQuery } from "../filters";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;
  const query: HistoryQuery = {};
  for (const field of ["desde", "hasta", "estado", "folio"]) {
    const values = search.getAll(field);
    query[field] = values.length > 1 ? values : values[0];
  }
  const filters = parseHistoryFilters(query);
  const { user, orders } = await listMyOrders(filters, "export");

  if (filters.error) {
    const back = new URL("/ventas/historial", request.url);
    back.search = search.toString();
    return NextResponse.redirect(back, 303);
  }

  return new Response(await buildOrderHistoryWorkbook(orders, user.name, filters), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mis-pedidos.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
