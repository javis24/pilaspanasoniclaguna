import { isSalesDay } from "@/app/lib/sales-report";

export const orderStatuses = ["pendiente", "pagado", "preparando", "enviado", "entregado", "cancelado"] as const;
export type HistoryQuery = Record<string, string | string[] | undefined>;

export function readHistoryId(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= 2_147_483_647 ? id : null;
}

export function parseHistoryFilters(query: HistoryQuery) {
  const from = isSalesDay(query.desde) ? query.desde : "";
  const to = isSalesDay(query.hasta) ? query.hasta : "";
  const status = orderStatuses.find((value) => value === query.estado) ?? "";
  const folioText = typeof query.folio === "string" ? query.folio.trim() : "";
  const folio = readHistoryId(folioText.replace(/^#\s*/, "").replace(/^0+(?=\d)/, ""));
  let error = "";

  if ((query.desde && !from) || (query.hasta && !to)) {
    error = "Selecciona fechas válidas.";
  } else if (from && to && from > to) {
    error = "La fecha inicial debe ser anterior o igual a la final.";
  } else if (query.estado && !status) {
    error = "Selecciona un estado de pedido válido.";
  } else if (Array.isArray(query.folio) || (folioText && folio === null)) {
    error = "Escribe un folio válido, por ejemplo #123.";
  }

  return {
    from, to, status, folio, error,
    folioText: folio?.toString() ?? folioText.slice(0, 14),
    requestedPage: readHistoryId(query.pagina) ?? 1,
    hasFilters: Boolean(from || to || status || folio),
  } as const;
}

export type HistoryFilters = ReturnType<typeof parseHistoryFilters>;

export function historyLink(filters: HistoryFilters, page: number, orderId?: number) {
  const query = new URLSearchParams();
  if (filters.from) query.set("desde", filters.from);
  if (filters.to) query.set("hasta", filters.to);
  if (filters.status) query.set("estado", filters.status);
  if (filters.folio !== null) query.set("folio", String(filters.folio));
  if (page > 1) query.set("pagina", String(page));
  const detail = orderId === undefined ? "" : "/" + orderId;
  return "/ventas/historial" + detail + (query.size ? "?" + query.toString() : "");
}
