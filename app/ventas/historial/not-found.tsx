import Link from "next/link";

export default function OrderNotFound() {
  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold">Pedido no disponible</h1>
        <Link href="/ventas/historial" className="mt-3 inline-flex min-h-11 items-center font-semibold text-indigo-800 hover:underline">
          Volver a mis pedidos
        </Link>
      </div>
    </main>
  );
}
