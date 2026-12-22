"use client";

import Link from "next/link";
import { useState } from "react";

const control = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-45";
const activeControl = " border-indigo-200 bg-indigo-50 text-indigo-900";

export default function SalesHeader({ sellerName, isAdmin, current, saving = false, hasDraft = false }: {
  sellerName: string;
  isAdmin: boolean;
  current: "capture" | "history";
  saving?: boolean;
  hasDraft?: boolean;
}) {
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.assign("/admin/login?destino=ventas");
    } catch {
      setLogoutError("No se pudo cerrar sesión. Intenta de nuevo.");
      setLoggingOut(false);
    }
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-indigo-700 font-bold text-white">PL</span>
          <div className="min-w-0">
            <p className="text-sm font-bold">Pilas Panasonic Laguna</p>
            <p className="break-words text-sm text-slate-600">{sellerName}</p>
          </div>
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Punto de venta">
          <Link href="/ventas" className={control + (current === "capture" ? activeControl : "")}
            aria-current={current === "capture" ? "page" : undefined}>
            Capturar pedido
          </Link>
          <Link href="/ventas/historial" className={control + (current === "history" ? activeControl : "")}
            aria-current={current === "history" ? "page" : undefined} aria-disabled={saving || undefined}
            onNavigate={(event) => {
              if (saving || (hasDraft && !window.confirm("El pedido en captura se perderá al abrir el historial. ¿Quieres continuar?"))) {
                event.preventDefault();
              }
            }}>
            Mis pedidos
          </Link>
          {isAdmin && <Link href="/dashboard" className={control}>Panel</Link>}
          <button type="button" className={control} onClick={logout} disabled={saving || loggingOut}>
            {loggingOut ? "Saliendo…" : "Cerrar sesión"}
          </button>
        </nav>
        {logoutError && <p role="alert" className="w-full text-sm text-red-700">{logoutError}</p>}
      </div>
    </header>
  );
}
