"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { manageSeller, type SellerActionState } from "./actions";

type Seller = { id: number; name: string; email: string; status: "activo" | "inactivo" | null };

const card = "min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const field = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 focus:outline-2 focus:outline-blue-600 disabled:bg-slate-100";
const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50";
const initialState: SellerActionState = {};

function Credentials({ email, password }: NonNullable<SellerActionState["credentials"]>) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(password);
      setCopyStatus("Contraseña copiada.");
    } catch {
      setCopyStatus("Selecciona la contraseña para copiarla manualmente.");
    }
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
      <p className="text-sm text-blue-950">Guarda la contraseña antes de cerrar este formulario. Solo se muestra aquí.</p>
      <p className="break-all text-sm font-medium text-slate-800">{email}</p>
      <label className="grid gap-1 text-sm font-semibold text-slate-900">Contraseña de acceso
        <input className={field + " font-mono"} type="text" readOnly value={password} />
      </label>
      <button className={secondary + " bg-white"} type="button" onClick={copyPassword}>Copiar contraseña</button>
      {copyStatus && <p className="text-sm text-blue-950" role="status">{copyStatus}</p>}
    </div>
  );
}

function Feedback({ result }: { result: SellerActionState }) {
  return (
    <>
      {result.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{result.error}</p>}
      {result.message && <p className="text-sm font-medium text-emerald-800" role="status">{result.message}</p>}
      {result.credentials && <Credentials key={result.credentials.password} {...result.credentials} />}
    </>
  );
}

function SellerEditor({ seller, onClose }: { seller: Seller | undefined; onClose: () => void }) {
  const [result, submit, pending] = useActionState(manageSeller, initialState);
  const [reset, submitReset, resetting] = useActionState(manageSeller, initialState);
  const [name, setName] = useState(seller?.name ?? "");
  const [email, setEmail] = useState(seller?.email ?? "");
  const [status, setStatus] = useState(seller?.status ?? "inactivo");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  return (
    <section className={card + " order-1 xl:order-2"} aria-labelledby="seller-editor">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="seller-editor" ref={title} tabIndex={-1} className="text-lg font-bold outline-none">
          {seller ? "Administrar vendedor" : "Nuevo vendedor"}
        </h2>
        <button type="button" className={secondary} onClick={onClose} disabled={pending || resetting}>Cerrar</button>
      </div>

      {!result.credentials && (
        <form action={submit} className="mb-4">
          <input type="hidden" name="operation" value={seller ? "update" : "create"} />
          {seller && <input type="hidden" name="sellerId" value={seller.id} />}
          <fieldset className="grid min-w-0 gap-3" disabled={pending || resetting}>
            <label className="grid gap-1 text-sm font-medium">Nombre
              <input className={field} name="name" required maxLength={255}
                value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-medium">Correo electrónico
              <input className={field} name="email" type="email" required maxLength={254}
                value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            {seller && (
              <label className="grid gap-1 text-sm font-medium">Estado de la cuenta
                <select className={field} name="status" value={status}
                  onChange={(event) => setStatus(event.target.value === "activo" ? "activo" : "inactivo")}>
                  <option value="activo">Activo</option>
                  <option value="inactivo">Inactivo</option>
                </select>
              </label>
            )}
            <button type="submit" className={primary + " justify-self-start"}>
              {pending ? "Guardando…" : seller ? "Guardar cambios" : "Crear vendedor"}
            </button>
          </fieldset>
        </form>
      )}
      <Feedback result={result} />

      {seller && (
        <details className="mt-5 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer py-2 text-sm font-semibold text-blue-800">Restablecer contraseña</summary>
          <div className="grid gap-3">
            <p className="text-sm text-slate-600">El vendedor deberá iniciar sesión con la nueva contraseña.</p>
            <form action={submitReset}>
              <input type="hidden" name="operation" value="reset" />
              <input type="hidden" name="sellerId" value={seller.id} />
              <button type="submit" className={secondary} disabled={resetting || pending}>
                {resetting ? "Generando…" : "Generar nueva contraseña"}
              </button>
            </form>
            <Feedback result={reset} />
          </div>
        </details>
      )}
    </section>
  );
}

export default function SellerManager({ sellers }: { sellers: Seller[] }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const selected = sellers.find(({ id }) => id === editing);
  const editorOpen = editing === "new" || selected !== undefined;
  const term = query.trim().toLocaleLowerCase("es-MX");
  const matches = sellers.filter(({ name, email }) =>
    name.toLocaleLowerCase("es-MX").includes(term) || email.toLowerCase().includes(term));

  return (
    <div className="min-w-0 space-y-6 text-slate-900">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Vendedores</h1>
          <p className="mt-2 text-slate-600">Administra las cuentas que tienen acceso al punto de venta.</p>
        </div>
        <button type="button" className={primary} onClick={() => setEditing("new")}>Nuevo vendedor</button>
      </header>

      <div className={"grid items-start gap-5 " + (editorOpen ? "xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.82fr)]" : "")}>
        <section className={card + " order-2 xl:order-1"} aria-labelledby="seller-list">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 id="seller-list" className="text-lg font-bold">Cuentas de vendedor</h2>
            {sellers.length > 0 && (
              <label className="grid min-w-0 gap-1 text-sm font-medium">Buscar por nombre o correo
                <input className={field} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
            )}
          </div>
          {matches.length ? (
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {matches.map((seller) => (
                <li key={seller.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold">{seller.name}</p>
                    <p className="break-all text-sm text-slate-600">{seller.email}</p>
                  </div>
                  <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (
                    seller.status === "activo" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"
                  )}>{seller.status === "activo" ? "Activo" : "Inactivo"}</span>
                  <button type="button" className={secondary} aria-label={"Administrar a " + seller.name}
                    aria-pressed={editing === seller.id} onClick={() => setEditing(seller.id)}>
                    Administrar
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-slate-200 pt-4 text-sm text-slate-600">
              {sellers.length ? "No hay vendedores que coincidan con la búsqueda." : "Todavía no hay vendedores registrados."}
            </p>
          )}
        </section>

        {editorOpen && (
          <SellerEditor key={editing} seller={selected} onClose={() => setEditing(null)} />
        )}
      </div>
    </div>
  );
}
