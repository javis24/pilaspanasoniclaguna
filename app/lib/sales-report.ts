import { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";

export const salesReportTimeZone = "America/Monterrey";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: salesReportTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
});
const zoneOffset = new Intl.DateTimeFormat("en", { timeZone: salesReportTimeZone, timeZoneName: "longOffset" });
const timestamp = new Intl.DateTimeFormat("es-MX", {
  timeZone: salesReportTimeZone, dateStyle: "medium", timeStyle: "short",
});

export const formatSaleDate = timestamp.format;
export type ReportParams = Record<string, string | string[] | undefined>;
type Source = "visita" | "tienda" | "sin-vendedor";
const pageSize = 25;

export function isSalesDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function salesDayStart(day: string) {
  const utcMidnight = new Date(day + "T00:00:00Z").getTime();
  const offset = zoneOffset.formatToParts(utcMidnight)
    .find(({ type }) => type === "timeZoneName")?.value.slice(3) ?? "";
  const [hours = 0, minutes = 0, seconds = 0] = offset.slice(1).split(":").map(Number);
  const direction = offset.startsWith("-") ? -1 : 1;
  return new Date(utcMidnight - direction * (hours * 3600 + minutes * 60 + seconds) * 1000);
}

export function salesDayEndExclusive(day: string) {
  if (day === "9999-12-31") return undefined;
  const tomorrow = new Date(day + "T00:00:00Z");
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return salesDayStart(tomorrow.toISOString().slice(0, 10));
}

function positiveNumber(value: ReportParams[string]) {
  return typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2_147_483_647
    ? Number(value)
    : null;
}

export function parseSalesFilters(query: ReportParams, now = new Date()) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const from = isSalesDay(query.desde) ? query.desde : today.slice(0, 7) + "-01";
  const to = isSalesDay(query.hasta) ? query.hasta : today;
  const seller = positiveNumber(query.vendedor);
  const channel: Exclude<Source, "visita"> | null =
    query.vendedor === "tienda" || query.vendedor === "sin-vendedor" ? query.vendedor : null;
  const invalidDates = [query.desde, query.hasta].some((value) => value !== undefined && !isSalesDay(value));
  const dateError = invalidDates ? "Selecciona fechas válidas." : from > to ? "La fecha inicial debe ser anterior o igual a la final." : "";
  return {
    from, to, seller, channel, dateError,
    selected: seller?.toString() ?? channel ?? "",
    requestedPage: positiveNumber(query.pagina) ?? 1,
  };
}

type Filters = ReturnType<typeof parseSalesFilters>;
type Summary = {
  source: Source;
  sellerId: number | null;
  sellerName: string | null;
  orders: bigint;
  canceled: Prisma.Decimal;
  gross: Prisma.Decimal;
  paid: Prisma.Decimal;
};
type Sale = {
  id: number;
  createdAt: Date;
  customerName: string;
  status: string | null;
  paymentStatus: string | null;
  total: Prisma.Decimal;
  source: Source;
  sellerName: string | null;
};

const sourceField = Prisma.sql`CASE
  WHEN v.sellerId IS NOT NULL THEN 'visita'
  WHEN o.paymentMethod = 'visita' THEN 'sin-vendedor'
  ELSE 'tienda'
END`;

export function reportSourceLabel(source: Source, sellerName: string | null) {
  if (source === "tienda") return "Tienda en línea";
  if (source === "sin-vendedor") return "Visita sin vendedor";
  return sellerName ?? "Vendedor de visita";
}

export function getReportSellers() {
  return prisma.users.findMany({
    where: { OR: [{ role: { in: ["admin", "staff"] } }, { pos_visits: { some: {} } }] },
    select: { id: true, name: true, status: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export async function getSalesReport(filters: Filters, scope: "page" | "export" = "page") {
  const from = salesDayStart(filters.from);
  const until = salesDayEndExclusive(filters.to);
  const before = until ? Prisma.sql`AND o.createdAt < ${until}` : Prisma.empty;
  const sourceFilter = filters.seller !== null
    ? Prisma.sql`AND v.sellerId = ${filters.seller}`
    : filters.channel
      ? Prisma.sql`AND ${sourceField} = ${filters.channel}`
      : Prisma.empty;
  const filteredOrders = Prisma.sql`
    FROM orders o
    LEFT JOIN pos_visit_orders v ON v.orderId = o.id
    LEFT JOIN users seller ON seller.id = v.sellerId
    WHERE o.createdAt >= ${from}
    ${before}
    ${sourceFilter}
  `;

  return prisma.$transaction(async (tx) => {
    const groups = await tx.$queryRaw<Summary[]>`
      SELECT ${sourceField} AS source, v.sellerId, seller.name AS sellerName,
        COUNT(*) AS orders,
        SUM(CASE WHEN o.status = 'cancelado' THEN 1 ELSE 0 END) AS canceled,
        SUM(CASE WHEN o.status = 'cancelado' THEN 0 ELSE o.total END) AS gross,
        SUM(CASE WHEN o.paymentStatus = 'pagado' AND COALESCE(o.status, '') <> 'cancelado'
          THEN o.total ELSE 0 END) AS paid
      ${filteredOrders}
      GROUP BY v.sellerId, seller.name, source
      ORDER BY gross DESC, orders DESC, seller.name ASC, v.sellerId ASC, source ASC
    `;
    const totals = groups.reduce((result, group) => ({
      orders: result.orders + Number(group.orders),
      canceled: result.canceled + Number(group.canceled),
      gross: result.gross.plus(group.gross),
      paid: result.paid.plus(group.paid),
    }), { orders: 0, canceled: 0, gross: new Prisma.Decimal(0), paid: new Prisma.Decimal(0) });
    const pages = Math.max(1, Math.ceil(totals.orders / pageSize));
    const page = scope === "export" ? 1 : Math.min(filters.requestedPage, pages);
    const offset = (page - 1) * pageSize;
    const pagination = scope === "export" ? Prisma.empty : Prisma.sql`LIMIT ${pageSize} OFFSET ${offset}`;
    const sales = await tx.$queryRaw<Sale[]>`
      SELECT o.id, o.createdAt, o.customerName, o.status, o.paymentStatus, o.total,
        ${sourceField} AS source, seller.name AS sellerName
      ${filteredOrders}
      ORDER BY o.createdAt DESC, o.id DESC
      ${pagination}
    `;

    return { groups, sales, totals, page, pages, offset };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
