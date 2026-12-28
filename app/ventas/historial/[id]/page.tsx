import type { Metadata } from "next";
import Link from "next/link";
import { formatMx } from "@/app/lib/pos-types";
import { formatSaleDate } from "@/app/lib/sales-report";
import SalesHeader from "../../SalesHeader";
import RemisionActions from "../../RemisionActions";
import { getMyOrder } from "../data";
import { historyLink, parseHistoryFilters, type HistoryQuery } from "../filters";
import OrderStates from "../OrderStates";

export const metadata: Metadata = { title: "Detalle del pedido | Punto de venta" };

const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";

export default async function SalesOrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<HistoryQuery>;
}) {
  const { user, order, notes } = await getMyOrder((await params).id);
  const filters = parseHistoryFilters(await searchParams);

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-950">
      <SalesHeader sellerName={user.name} isAdmin={user.role === "admin"} current="history" />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6 lg:py-9">
        <Link href={historyLink(filters, filters.requestedPage)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-800 hover:underline">
          ← Volver a mis pedidos
        </Link>

        <header className={panel + " flex flex-wrap items-start justify-between gap-4"}>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Pedido #{order.id}</h1>
            <time dateTime={order.createdAt.toISOString()} className="mt-1 block text-sm text-slate-600">
              {formatSaleDate(order.createdAt)}
            </time>
          </div>
          <OrderStates status={order.status} paymentStatus={order.paymentStatus} />
        </header>

        <RemisionActions orderId={order.id} />
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <section className={panel} aria-labelledby="order-products">
            <h2 id="order-products" className="mb-2 text-lg font-bold">Productos</h2>
            {order.order_items.length ? (
              <ul className="divide-y divide-slate-200">
                {order.order_items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
                    <div className="min-w-0 basis-40 grow">
                      <p className="break-words text-sm font-semibold">{item.products.name}</p>
                      <p className="break-words text-xs text-slate-600">
                        {item.products.sku && item.products.sku + " · "}
                        {item.quantity} × {formatMx(Number(item.price))}
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{formatMx(Number(item.subtotal))}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="py-3 text-sm text-slate-600">Las partidas de este pedido ya no están disponibles.</p>}
            <div className="flex items-baseline justify-between gap-2 border-t border-slate-200 pt-3">
              <p className="text-sm font-semibold">Total del pedido</p>
              <p className="text-lg font-bold tabular-nums">{formatMx(Number(order.total))}</p>
            </div>
          </section>

          <section className={panel} aria-labelledby="order-delivery">
            <h2 id="order-delivery" className="text-lg font-bold">Cliente y entrega</h2>
            <dl className="mt-4 grid gap-4 text-sm">
              <div>
                <dt className="font-medium text-slate-600">Cliente</dt>
                <dd className="mt-1 break-words font-semibold">{order.customerName}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-600">Dirección de entrega</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words">{order.shippingAddress || "Sin dirección registrada"}</dd>
              </div>
              {notes && (
                <div>
                  <dt className="font-medium text-slate-600">Notas de entrega</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words">{notes}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </main>
    </div>
  );
}
