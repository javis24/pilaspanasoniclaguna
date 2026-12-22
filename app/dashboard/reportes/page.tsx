import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { getCurrentAdmin } from "@/app/lib/auth";
import { formatMx } from "@/app/lib/pos-types";
import {
  formatSaleDate, getReportSellers, getSalesReport, parseSalesFilters, reportSourceLabel,
  type ReportParams,
} from "@/app/lib/sales-report";

export const metadata: Metadata = { title: "Reportes de ventas | Panasonic Store" };

const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-2 focus:outline-blue-600";
const panel = "min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";
const tableHeading = "px-4 py-3 font-semibold";
const cell = "px-4 py-3";
const amountCell = cell + " whitespace-nowrap text-right tabular-nums";

const statusColor: Record<string, string> = {
  pagado: "bg-emerald-50 text-emerald-800",
  entregado: "bg-emerald-50 text-emerald-800",
  preparando: "bg-violet-50 text-violet-800",
  enviado: "bg-blue-50 text-blue-800",
  cancelado: "bg-red-50 text-red-800",
  fallido: "bg-red-50 text-red-800",
  pendiente: "bg-amber-50 text-amber-800",
};

function Status({ value }: { value: string | null }) {
  const status = value ?? "pendiente";
  return <span className={"inline-block rounded-full px-2.5 py-1 text-xs font-medium capitalize " + (statusColor[status] ?? statusColor.pendiente)}>
    {status}
  </span>;
}

export default async function ReportesPage({ searchParams }: { searchParams: Promise<ReportParams> }) {
  if (!(await getCurrentAdmin())) redirect("/admin/login");

  const filters = parseSalesFilters(await searchParams);
  const [sellers, report] = await Promise.all([
    getReportSellers(),
    filters.dateError ? null : getSalesReport(filters),
  ]);

  function reportLink(vendor: string, page = 1) {
    const params = new URLSearchParams({ desde: filters.from, hasta: filters.to });
    if (vendor) params.set("vendedor", vendor);
    if (page > 1) params.set("pagina", String(page));
    return "/dashboard/reportes?" + params.toString();
  }

  return (
    <div className="min-w-0 space-y-6 text-slate-900">
      <header>
        <h1 className="text-3xl font-bold">Reportes de ventas</h1>
        <p className="mt-2 text-slate-600">Consulta los pedidos por periodo y quién registró cada venta.</p>
      </header>

      <section className={panel + " p-4 sm:p-5"} aria-label="Filtros del reporte">
        <form key={reportLink(filters.selected)} action="/dashboard/reportes" method="get"
          className="grid items-end gap-4 lg:grid-cols-[1fr_1fr_minmax(0,1.5fr)_auto]">
          <label className="grid min-w-0 gap-1 text-sm font-medium">Desde
            <input type="date" name="desde" defaultValue={filters.from} required className={field} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-medium">Hasta
            <input type="date" name="hasta" defaultValue={filters.to} required className={field} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-medium">Vendedor o canal
            <select name="vendedor" className={field} defaultValue={filters.selected}>
              <option value="">Todos</option>
              <option value="tienda">Tienda en línea</option>
              <option value="sin-vendedor">Visita sin vendedor</option>
              {filters.seller !== null && !sellers.some(({ id }) => id === filters.seller) && (
                <option value={filters.selected}>Vendedor #{filters.seller}</option>
              )}
              {sellers.map(({ id, name, status }) => (
                <option key={id} value={id}>{name}{status === "inactivo" ? " (inactivo)" : ""}</option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800">
              Aplicar
            </button>
            <button type="submit" formAction="/dashboard/reportes/excel"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">
              <Download aria-hidden="true" size={17} />
              Descargar Excel
            </button>
            <Link href="/dashboard/reportes" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">
              Mes actual
            </Link>
          </div>
        </form>
        <p className="mt-3 text-xs text-slate-500">Fechas y horarios de La Laguna.</p>
        {filters.dateError && <p className="mt-2 text-sm font-medium text-red-700" role="alert">{filters.dateError}</p>}
      </section>

      {report && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4" aria-label="Totales del periodo">
            {[
              { label: "Pedidos registrados", value: String(report.totals.orders), detail: `${report.totals.canceled} cancelados` },
              { label: "Importe registrado", value: formatMx(report.totals.gross.toNumber()), detail: "Excluye pedidos cancelados" },
              { label: "Marcado como pagado", value: formatMx(report.totals.paid.toNumber()), detail: "Solo pedidos vigentes con pago registrado" },
              { label: "Por cobrar", value: formatMx(report.totals.gross.minus(report.totals.paid).toNumber()), detail: "Importe vigente sin pago registrado" },
            ].map(({ label, value, detail }) => (
              <div className={panel + " p-4 sm:p-5"} key={label}>
                <p className="text-sm font-medium text-slate-600">{label}</p>
                <p className="mt-2 break-words text-2xl font-bold tabular-nums">{value}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </div>
            ))}
          </section>

          <section className={panel} aria-labelledby="seller-summary">
            <h2 id="seller-summary" className="px-4 py-4 text-lg font-bold sm:px-5">Ventas por vendedor y canal</h2>
            {report.groups.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th scope="col" className={tableHeading}>Vendedor o canal</th>
                      <th scope="col" className={tableHeading + " text-right"}>Pedidos</th>
                      <th scope="col" className={tableHeading + " text-right"}>Cancelados</th>
                      <th scope="col" className={tableHeading + " text-right"}>Importe registrado</th>
                      <th scope="col" className={tableHeading + " text-right"}>Marcado como pagado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.groups.map((group) => {
                      const vendor = group.sellerId?.toString() ?? group.source;
                      const label = reportSourceLabel(group.source, group.sellerName);
                      return (
                        <tr key={vendor}>
                          <th scope="row" className={cell + " font-semibold"}>
                            <Link className="text-blue-700 hover:underline" href={reportLink(vendor)}>{label}</Link>
                          </th>
                          <td className={amountCell}>{String(group.orders)}</td>
                          <td className={amountCell}>{String(group.canceled)}</td>
                          <td className={amountCell}>{formatMx(Number(group.gross))}</td>
                          <td className={amountCell}>{formatMx(Number(group.paid))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <p className="border-t border-slate-200 p-5 text-sm text-slate-600">No hay ventas para los filtros seleccionados.</p>}
          </section>

          <section className={panel} aria-labelledby="sales-list">
            <h2 id="sales-list" className="px-4 py-4 text-lg font-bold sm:px-5">Detalle de pedidos</h2>
            {report.sales.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th scope="col" className={tableHeading}>Folio</th>
                        <th scope="col" className={tableHeading}>Fecha y hora</th>
                        <th scope="col" className={tableHeading}>Cliente</th>
                        <th scope="col" className={tableHeading}>Vendedor o canal</th>
                        <th scope="col" className={tableHeading}>Pedido</th>
                        <th scope="col" className={tableHeading}>Pago</th>
                        <th scope="col" className={tableHeading + " text-right"}>Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.sales.map((sale) => (
                        <tr key={sale.id} className="hover:bg-slate-50">
                          <th scope="row" className={cell + " font-semibold"}>
                            <Link href={`/dashboard/pedidos/${sale.id}`} className="text-blue-700 hover:underline" aria-label={`Ver pedido ${sale.id}`}>
                              #{sale.id}
                            </Link>
                          </th>
                          <td className={cell + " whitespace-nowrap"}>{formatSaleDate(sale.createdAt)}</td>
                          <td className={cell + " break-words"}>{sale.customerName}</td>
                          <td className={cell}>{reportSourceLabel(sale.source, sale.sellerName)}</td>
                          <td className={cell}><Status value={sale.status} /></td>
                          <td className={cell}><Status value={sale.paymentStatus} /></td>
                          <td className={amountCell + " font-semibold"}>{formatMx(Number(sale.total))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <nav aria-label="Páginas del reporte" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm">
                  <p className="text-slate-600">
                    {report.offset + 1}–{report.offset + report.sales.length} de {report.totals.orders} pedidos
                  </p>
                  {report.pages > 1 && (
                    <div className="flex items-center gap-3">
                      {report.page > 1 && <Link className="font-semibold text-blue-700 hover:underline" href={reportLink(filters.selected, report.page - 1)}>Anterior</Link>}
                      <span>Página {report.page} de {report.pages}</span>
                      {report.page < report.pages && <Link className="font-semibold text-blue-700 hover:underline" href={reportLink(filters.selected, report.page + 1)}>Siguiente</Link>}
                    </div>
                  )}
                </nav>
              </>
            ) : <p className="border-t border-slate-200 p-5 text-sm text-slate-600">Los pedidos del periodo aparecerán aquí.</p>}
          </section>
        </>
      )}
    </div>
  );
}
