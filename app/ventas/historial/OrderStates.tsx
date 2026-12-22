const colors: Record<string, string> = {
  pendiente: "bg-amber-50 text-amber-900",
  pagado: "bg-emerald-50 text-emerald-900",
  preparando: "bg-indigo-50 text-indigo-900",
  enviado: "bg-sky-50 text-sky-900",
  entregado: "bg-emerald-50 text-emerald-900",
  cancelado: "bg-red-50 text-red-900",
  fallido: "bg-red-50 text-red-900",
};

export default function OrderStates({ status, paymentStatus }: {
  status: string | null;
  paymentStatus: string | null;
}) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-2">
      {[
        { label: "Pedido", value: status ?? "pendiente" },
        { label: "Pago", value: paymentStatus ?? "pendiente" },
      ].map(({ label, value }) => (
        <div key={label} className="flex items-center gap-2">
          <dt className="text-xs font-medium text-slate-600">{label}</dt>
          <dd className={"rounded-md px-2 py-1 text-xs font-semibold capitalize " + (colors[value] ?? "bg-slate-100 text-slate-800")}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
