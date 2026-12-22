import writeExcelFile from "write-excel-file/node";
import { reportSourceLabel, salesReportTimeZone, type getSalesReport } from "@/app/lib/sales-report";

type Report = Awaited<ReturnType<typeof getSalesReport>>;
type OrderHistoryRow = Omit<Report["sales"][number], "source" | "sellerName">;

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: salesReportTimeZone,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function excelLocalTime(date: Date) {
  const parts = Object.fromEntries(clock.formatToParts(date).map(({ type, value }) => [type, value]));
  // Excel timestamps store a calendar date and time without a timezone.
  return new Date(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
}

function dateTimeCell(date: Date) {
  return { value: excelLocalTime(date), type: Date, format: "dd/mm/yyyy hh:mm" };
}

function dateCell(day: string) {
  return day ? { value: new Date(day + "T00:00:00Z"), type: Date, format: "dd/mm/yyyy" } : "Sin límite";
}

function header(labels: string[]) {
  return labels.map((value) => ({
    value, type: String, fontWeight: "bold" as const, color: "#FFFFFF", backgroundColor: "#1E3A8A",
  }));
}

function money(value: number) {
  return { value, type: Number, format: '"$"#,##0.00' };
}

export function buildSalesWorkbook(report: Report, period: { from: string; to: string }, vendor: string) {
  const summaryRows = report.groups.map((group) => [
    { value: reportSourceLabel(group.source, group.sellerName), type: String },
    Number(group.orders),
    Number(group.canceled),
    money(Number(group.gross)),
    money(Number(group.paid)),
    money(group.gross.minus(group.paid).toNumber()),
  ]);
  const detailRows = report.sales.map((sale) => [
    sale.id,
    dateTimeCell(sale.createdAt),
    { value: sale.customerName, type: String },
    { value: reportSourceLabel(sale.source, sale.sellerName), type: String },
    sale.status ?? "pendiente",
    sale.paymentStatus ?? "pendiente",
    money(Number(sale.total)),
  ]);

  return writeExcelFile([
    {
      sheet: "Resumen",
      columns: [32, 12, 14, 24, 24, 18].map((width) => ({ width })),
      showGridLines: false,
      data: [
        [{ value: "Reporte de ventas", type: String, fontWeight: "bold", fontSize: 16 }],
        ["Desde", dateCell(period.from)],
        ["Hasta", dateCell(period.to)],
        ["Vendedor o canal", { value: vendor, type: String }],
        [],
        header(["Vendedor o canal", "Pedidos", "Cancelados", "Registrado (MXN)", "Pagado (MXN)", "Por cobrar (MXN)"]),
        ...summaryRows,
        [
          { value: "Total del periodo", type: String, fontWeight: "bold" },
          report.totals.orders,
          report.totals.canceled,
          money(report.totals.gross.toNumber()),
          money(report.totals.paid.toNumber()),
          money(report.totals.gross.minus(report.totals.paid).toNumber()),
        ],
        ["Los importes del resumen excluyen pedidos cancelados."],
      ],
    },
    {
      sheet: "Detalle de pedidos",
      columns: [12, 24, 37, 33, 18, 17, 18].map((width) => ({ width })),
      stickyRowsCount: 1,
      data: [
        header(["Folio", "Fecha y hora (La Laguna)", "Cliente", "Vendedor o canal", "Estado del pedido", "Estado del pago", "Total (MXN)"]),
        ...detailRows,
      ],
    },
  ]).toArrayBuffer();
}

export function buildOrderHistoryWorkbook(
  orders: OrderHistoryRow[],
  sellerName: string,
  filters: { from: string; to: string; status: string; folio: number | null },
) {
  const detailRows = orders.map((order) => [
    order.id,
    dateTimeCell(order.createdAt),
    { value: order.customerName, type: String },
    order.status ?? "pendiente",
    order.paymentStatus ?? "pendiente",
    money(Number(order.total)),
  ]);

  return writeExcelFile([
    {
      sheet: "Mis pedidos",
      columns: [14, 26, 38, 22, 20, 18].map((width) => ({ width })),
      stickyRowsCount: 6,
      data: [
        [{ value: "Mis pedidos", type: String, fontWeight: "bold", fontSize: 16 }],
        ["Vendedor", { value: sellerName, type: String }],
        ["Desde", dateCell(filters.from), "Hasta", dateCell(filters.to)],
        ["Estado", filters.status || "Todos", "Folio", filters.folio ?? "Todos", "Pedidos", orders.length],
        [],
        header(["Folio", "Fecha y hora (La Laguna)", "Cliente", "Estado del pedido", "Estado del pago", "Total (MXN)"]),
        ...detailRows,
      ],
    },
  ]).toArrayBuffer();
}
