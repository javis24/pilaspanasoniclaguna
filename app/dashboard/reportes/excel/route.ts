import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/app/lib/auth";
import { getReportSellers, getSalesReport, parseSalesFilters, reportSourceLabel } from "@/app/lib/sales-report";
import { buildSalesWorkbook } from "@/app/lib/sales-report-excel";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!(await getCurrentAdmin())) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  const query = request.nextUrl.searchParams;
  if (["desde", "hasta", "vendedor"].some((key) => query.getAll(key).length > 1)) {
    return NextResponse.json({ message: "Envía un solo valor por filtro." }, { status: 400 });
  }

  const selected = query.get("vendedor") ?? "";
  const filters = parseSalesFilters(Object.fromEntries(query));
  if (filters.dateError) {
    const back = new URL("/dashboard/reportes", request.url);
    back.search = query.toString();
    return NextResponse.redirect(back, 303);
  }
  if (selected && selected !== filters.selected) {
    return NextResponse.json({ message: "El vendedor o canal seleccionado no es válido." }, { status: 400 });
  }

  const [report, sellers] = await Promise.all([
    getSalesReport(filters, "export"),
    filters.seller === null ? [] : getReportSellers(),
  ]);
  const vendor = filters.seller !== null
    ? sellers.find((seller) => seller.id === filters.seller)?.name ?? `Vendedor #${filters.seller}`
    : filters.channel ? reportSourceLabel(filters.channel, null) : "Todos";
  const bytes = await buildSalesWorkbook(report, filters, vendor);
  const filename = `ventas-${filters.from}-a-${filters.to}${filters.selected ? "-" + filters.selected : ""}.xlsx`;

  return new Response(bytes, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
