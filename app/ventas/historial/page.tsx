import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { formatMx } from "@/app/lib/pos-types";
import { formatSaleDate } from "@/app/lib/sales-report";
import SalesHeader from "../SalesHeader";
import { listMyOrders } from "./data";
import { historyLink, orderStatuses, parseHistoryFilters, type HistoryQuery } from "./filters";
import OrderStates from "./OrderStates";

export const metadata: Metadata = { title: "Mis pedidos | Punto de venta" };

const navigation = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50";
const field = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:outline-2 focus:outline-indigo-600";

export default async function SalesHistoryPage({ searchParams }: {
  searchParams: Promise<HistoryQuery>;
}) {
  const filters = parseHistoryFilters(await searchParams);
  const { user, orders, total, page, pages, amounts } = await listMyOrders(filters);

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-950">
      <SalesHeader sellerName={user.name} isAdmin={user.role === "admin"} current="history" />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6 lg:py-9">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Mis pedidos</h1>
          {!filters.error && (
            <p className="text-sm text-slate-600">
              {total} {total === 1 ? "pedido" : "pedidos"}{filters.hasFilters ? " con estos filtros" : " registrados"}
            </p>
          )}
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Filtros de mis pedidos">
          <form action="/ventas/historial" method="get"
            key={historyLink(filters, 1) + "|" + filters.folioText + "|" + filters.error}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Folio
              <input className={field} type="search" inputMode="numeric" name="folio"
                defaultValue={filters.folioText} placeholder="Ej. 123" maxLength={14} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Estado del pedido
              <select className={field} name="estado" defaultValue={filters.status}>
                <option value="">Todos los estados</option>
                {orderStatuses.map((status) => (
                  <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Desde
              <input className={field} type="date" name="desde" defaultValue={filters.from} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Hasta
              <input className={field} type="date" name="hasta" defaultValue={filters.to} />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
              <button type="submit" className="min-h-11 rounded-lg bg-indigo-700 px-4 text-sm font-semibold text-white hover:bg-indigo-800">
                Buscar pedidos
              </button>
              <button type="submit" formAction="/ventas/historial/excel" className={navigation + " gap-2"}>
                <Download aria-hidden="true" size={17} />
                Descargar Excel
              </button>
              <Link href="/ventas/historial" className={navigation}>Limpiar filtros</Link>
            </div>
          </form>
          {filters.error && <p className="mt-3 text-sm font-medium text-red-800" role="alert">{filters.error}</p>}
        </section>

        {!filters.error && (
          <section className="space-y-2" aria-labelledby="order-summary">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="order-summary" className="text-lg font-bold">Resumen de ventas</h2>
              <p className="text-xs text-slate-600">Importes en MXN. Excluyen pedidos cancelados.</p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                { label: "Total vendido", value: amounts.sold, color: "text-indigo-900" },
                { label: "Pagado", value: amounts.paid, color: "text-emerald-800" },
                { label: "Por cobrar", value: amounts.due, color: "text-amber-900" },
              ].map(({ label, value, color }) => (
                <div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <dt className="text-sm font-medium text-slate-600">{label}</dt>
                  <dd className={"mt-1 break-words text-2xl font-bold tabular-nums " + color}>{formatMx(value.toNumber())}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {filters.error ? null : orders.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {orders.map((order) => (
              <li key={order.id} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={historyLink(filters, page, order.id)}
                      className="inline-flex min-h-11 items-center rounded-md text-base font-bold text-indigo-800 hover:underline"
                      aria-label={`Ver pedido ${order.id}`}>
                      Pedido #{order.id}
                    </Link>
                    <time dateTime={order.createdAt.toISOString()} className="block text-xs text-slate-600">
                      {formatSaleDate(order.createdAt)}
                    </time>
                  </div>
                  <p className="mt-2 text-base font-bold tabular-nums">{formatMx(Number(order.total))}</p>
                </div>
                <p className="break-words text-sm font-medium text-slate-800">{order.customerName}</p>
                <OrderStates status={order.status} paymentStatus={order.paymentStatus} />
              </li>
            ))}
          </ul>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-700">
              {filters.hasFilters ? "No encontramos pedidos con estos filtros." : "Aún no tienes pedidos registrados."}
            </p>
            {!filters.hasFilters && <Link href="/ventas" className={navigation + " mt-4"}>Capturar un pedido</Link>}
          </section>
        )}

        {pages > 1 && (
          <nav aria-label="Páginas de mis pedidos" className="flex flex-wrap items-center gap-3 text-sm">
            {page > 1 && <Link className={navigation} href={historyLink(filters, page - 1)}>Anterior</Link>}
            <p className="text-slate-600">Página {page} de {pages}</p>
            {page < pages && <Link className={navigation} href={historyLink(filters, page + 1)}>Siguiente</Link>}
          </nav>
        )}
      </main>
    </div>
  );
}
