"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { v4 as uuid } from "uuid";
import { formatMx, type PosCustomer, type PosCustomerMatch, type PosProduct, type PosReceipt } from "@/app/lib/pos-types";
import SalesHeader from "./SalesHeader";
import RemisionActions from "./RemisionActions";

const field = "min-h-12 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-45";
const primary = "inline-flex min-h-12 items-center justify-center rounded-lg bg-indigo-700 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-50";
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";

type CartLine = { product: PosProduct; quantity: number };
type Search<T> = { term: string; results: T[]; error: string };

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (response.status === 401) {
    throw new Error("Tu sesión terminó. Abre el inicio de sesión en otra pestaña y vuelve a intentar.");
  }
  if (!response.ok) throw new Error(data.message || "No se pudo completar la solicitud.");
  return data;
}

async function submit<T>(data: object): Promise<T> {
  const response = await fetch("/api/ventas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return readResponse<T>(response);
}

function useSearch<T>(resource: "products" | "customers", input: string, active = true) {
  const term = input.trim();
  const enabled = active && (resource === "products" || term.length >= 2);
  const [search, setSearch] = useState<Search<T> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const query = new URLSearchParams({ resource, q: term });
        const response = await fetch("/api/ventas?" + query, { signal: controller.signal });
        const { results } = await readResponse<{ results: T[] }>(response);
        if (!controller.signal.aborted) setSearch({ term, results, error: "" });
      } catch (error) {
        if (!controller.signal.aborted) {
          setSearch({ term, results: [], error: error instanceof Error ? error.message : "Error de conexión." });
        }
      }
    }, term ? 220 : 0);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [enabled, resource, term]);

  const current = enabled && search?.term === term ? search : null;
  return { results: current?.results ?? [], error: current?.error ?? "", loading: enabled && !current };
}

function CustomerPicker({ customer, choose, disabled }: {
  customer: PosCustomer | null;
  choose: (customer: PosCustomer | null) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [account, setAccount] = useState<PosCustomerMatch | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const matches = useSearch<PosCustomerMatch>("customers", query, !customer && !creating);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const result = await submit<{ customer: PosCustomer; created: boolean }>({
        action: "customer", ...values, accountId: account?.id,
      });
      choose(result.customer);
      setCreating(false);
      setMessage(result.created ? "Cliente registrado." : "Se seleccionó la ficha de cliente existente.");
      setAccount(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar al cliente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={panel} aria-labelledby="customer-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="customer-heading" className="text-lg font-bold">Cliente</h2>
        {customer ? (
          <button className={secondary} type="button" disabled={disabled} onClick={() => { choose(null); setMessage(""); }}>Cambiar cliente</button>
        ) : (
          <button className={secondary} type="button" disabled={saving || disabled} onClick={() => { setCreating(!creating); setAccount(null); setError(""); }}>
            {creating ? "Buscar cliente" : "+ Nuevo cliente"}
          </button>
        )}
      </div>

      {customer ? (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
          <p className="break-words font-semibold text-indigo-950">{customer.name}</p>
          <p className="break-words text-sm text-slate-700">{customer.phone}{customer.email && " · " + customer.email}</p>
          {message && <p role="status" className="mt-2 text-sm text-indigo-800">{message}</p>}
        </div>
      ) : creating ? (
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">Nombre o razón social
            <input className={field} name="name" autoComplete="organization" defaultValue={account?.name} required minLength={2} maxLength={120} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Teléfono
            <input className={field} name="phone" type="tel" autoComplete="tel" defaultValue={account?.phone} required maxLength={32} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Correo (opcional)
            <input className={field} name="email" autoComplete="email" type="email" defaultValue={account?.email ?? ""} maxLength={254} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Dirección habitual (opcional)
            <input className={field} name="address" autoComplete="street-address" maxLength={500} />
          </label>
          {error && <p className="text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
          <button className={primary + " sm:col-span-2 sm:justify-self-start"} disabled={saving || disabled}>
            {saving ? "Guardando…" : account ? "Usar esta cuenta" : "Guardar y seleccionar"}
          </button>
        </form>
      ) : (
        <>
          <label className="sr-only" htmlFor="customer-search">Buscar cliente</label>
          <input className={field} id="customer-search" type="search" value={query} disabled={disabled}
            onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, teléfono o correo" />
          <div aria-live="polite" className="mt-2">
            {matches.loading && <p className="text-sm text-slate-600">Buscando clientes…</p>}
            {matches.error && <p className="text-sm text-red-700" role="alert">{matches.error}</p>}
            {!matches.loading && !matches.error && query.trim().length >= 2 && matches.results.length === 0 &&
              <p className="text-sm text-slate-600">No encontramos clientes. Puedes registrar uno nuevo.</p>}
          </div>
          {matches.results.length > 0 && (
            <ul className="mt-2 max-h-60 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200">
              {matches.results.map((match) => (
                <li key={(match.account ? "account-" : "customer-") + match.id}>
                  <button type="button" className="w-full break-words px-3 py-3 text-left hover:bg-indigo-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600"
                    onClick={() => {
                      if (match.account) {
                        setAccount(match);
                        setCreating(true);
                      } else {
                        choose(match);
                      }
                    }}>
                    <span className="block text-sm font-semibold">{match.name}</span>
                    <span className="block text-sm text-slate-600">{match.phone}{match.email && " · " + match.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export default function SalesDesk({ sellerName, isAdmin }: { sellerName: string; isAdmin: boolean }) {
  const [customer, setCustomer] = useState<PosCustomer | null>(null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const products = useSearch<PosProduct>("products", query, !receipt);
  const subtotal = cart.reduce((sum, line) => sum + line.quantity * line.product.priceCents, 0);
  const units = cart.reduce((sum, line) => sum + line.quantity, 0);

  function chooseCustomer(next: PosCustomer | null) {
    setCustomer(next);
    setAddress(next?.address ?? "");
  }

  function addProduct(product: PosProduct) {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (!existing) return current.length < 100 ? [...current, { product, quantity: 1 }] : current;
      if (existing.quantity >= Math.min(product.stock, 999)) return current;
      return current.map((line) => line === existing ? { product, quantity: line.quantity + 1 } : line);
    });
  }

  function changeQuantity(id: number, quantity: number) {
    setCart((current) => current
      .filter((line) => line.product.id !== id || quantity > 0)
      .map((line) => line.product.id === id ? { ...line, quantity: Math.min(quantity, 999, line.product.stock) } : line));
  }

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customer || !cart.length || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      requestId.current ??= uuid();
      const result = await submit<{ receipt: PosReceipt }>({
        action: "order", requestId: requestId.current, customerId: customer.id,
        address, notes, items: cart.map(({ product, quantity }) => ({ id: product.id, quantity })),
      });
      setReceipt(result.receipt);
      setCart([]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar el pedido. Intenta de nuevo.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  function startOrder() {
    requestId.current = null;
    chooseCustomer(null);
    setNotes("");
    setQuery("");
    setReceipt(null);
  }

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-950">
      <SalesHeader sellerName={sellerName} isAdmin={isAdmin} current="capture" saving={sending}
        hasDraft={!receipt && (cart.length > 0 || customer !== null || Boolean(address.trim() || notes.trim()))} />

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10">
        <h1 className="mb-5 text-2xl font-bold tracking-tight sm:text-3xl">Punto de venta</h1>
        {receipt ? (
          <section className={panel + " mx-auto max-w-xl"} aria-live="polite">
            <p className="text-sm font-semibold text-emerald-800">Pedido registrado</p>
            <h2 className="mt-2 text-3xl font-bold">Folio #{receipt.id}</h2>
            <p className="mt-2 break-words text-slate-700">{customer?.name} · {formatMx(receipt.totalCents / 100)}</p>
            <p className="mt-1 text-sm text-slate-600">Pendiente de confirmar.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={startOrder}>Nuevo pedido</button>
              <Link href={`/ventas/historial/${receipt.id}`} className={secondary}>Ver mi pedido</Link>
              {isAdmin && <Link href={"/dashboard/pedidos/" + receipt.id} className={secondary}>Ver en el panel</Link>}
            </div>
            <div className="mt-5">
              <RemisionActions orderId={receipt.id} />
            </div>
          </section>
        ) : (
          <>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,0.68fr)] lg:gap-5">
              <div className="grid min-w-0 gap-4 lg:gap-5">
                <CustomerPicker customer={customer} choose={chooseCustomer} disabled={sending} />
                <section className={panel} aria-labelledby="product-heading">
                  <h2 id="product-heading" className="mb-4 text-lg font-bold">Productos</h2>
                  <label htmlFor="product-search" className="sr-only">Buscar productos</label>
                  <input id="product-search" type="search" className={field} value={query}
                    placeholder="Buscar por producto o SKU" onChange={(event) => setQuery(event.target.value)} />
                  <div aria-live="polite" className="mt-2 text-sm text-slate-600">
                    {products.loading && <p>Buscando productos…</p>}
                    {products.error && <p className="text-red-700" role="alert">{products.error}</p>}
                    {!products.loading && !products.error && !products.results.length && <p>No encontramos productos.</p>}
                  </div>
                  <ul className="divide-y divide-slate-200">
                    {products.results.map((product) => {
                      const quantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
                      return (
                        <li key={product.id} className="flex items-center gap-3 py-3">
                          {product.image && (
                            <Image src={product.image} alt="" width={48} height={48}
                              className="hidden size-12 shrink-0 rounded-lg border border-slate-200 object-contain sm:block" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-semibold">{product.name}</p>
                            <p className="break-words text-xs text-slate-600">{product.sku && product.sku + " · "}{product.stock > 0 ? product.stock + " disponibles" : "Agotado"}</p>
                            <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatMx(product.priceCents / 100)}</p>
                          </div>
                          <button type="button" className={secondary} aria-label={"Agregar " + product.name}
                            onClick={() => addProduct(product)} disabled={sending || quantity >= Math.min(product.stock, 999) || (!quantity && cart.length >= 100) || product.priceCents <= 0}>
                            Agregar
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>

              <section id="pedido" className={panel + " scroll-mt-3 lg:sticky lg:top-4"} aria-labelledby="order-heading">
                <h2 id="order-heading" className="text-lg font-bold">Pedido</h2>
                <form onSubmit={saveOrder} className="mt-3 grid gap-4">
                  {cart.length ? (
                    <ul className="max-h-64 divide-y divide-slate-200 overflow-y-auto">
                      {cart.map(({ product, quantity }) => (
                        <li key={product.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2">
                          <div className="min-w-0 flex-1 basis-28">
                            <p className="break-words text-sm font-semibold">{product.name}</p>
                            <p className="text-sm tabular-nums text-slate-700">{formatMx(product.priceCents * quantity / 100)}</p>
                          </div>
                          <div className="flex shrink-0 items-center">
                            <button type="button" className={secondary + " min-w-11"} disabled={sending}
                              aria-label={(quantity === 1 ? "Quitar " : "Reducir cantidad de ") + product.name}
                              onClick={() => changeQuantity(product.id, quantity - 1)}>−</button>
                            <span className="min-w-8 px-1 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                            <button type="button" className={secondary + " min-w-11"} aria-label={"Aumentar cantidad de " + product.name}
                              onClick={() => changeQuantity(product.id, quantity + 1)} disabled={sending || quantity >= Math.min(product.stock, 999)}>+</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-slate-600">Agrega productos al pedido.</p>}
                  <label className="grid gap-1 text-sm font-medium">Dirección de entrega
                    <textarea className={field} rows={2} autoComplete="street-address" value={address}
                      onChange={(event) => setAddress(event.target.value)} maxLength={500} required disabled={sending} />
                  </label>
                  <label className="grid gap-1 text-sm font-medium">Notas de entrega (opcional)
                    <textarea className={field} rows={2} value={notes}
                      onChange={(event) => setNotes(event.target.value)} maxLength={1000} disabled={sending} />
                  </label>
                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200 pt-3">
                    <span className="text-sm font-semibold">Total de productos</span>
                    <output className="text-xl font-bold tabular-nums">{formatMx(subtotal / 100)}</output>
                  </div>
                  {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                  <button className={primary} type="submit" disabled={sending || !cart.length || !customer || !address.trim()}>
                    {sending ? "Registrando…" : "Registrar pedido"}
                  </button>
                </form>
              </section>
            </div>
            {units > 0 && (
              <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
                <a href="#pedido" className={primary + " flex w-full justify-between gap-2 text-left"}>
                  <span>Revisar pedido · {units} {units === 1 ? "pieza" : "piezas"}</span>
                  <span className="tabular-nums">{formatMx(subtotal / 100)}</span>
                </a>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
