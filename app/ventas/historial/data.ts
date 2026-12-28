import { Prisma } from "@prisma/client";
import { notFound } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { salesDayEndExclusive, salesDayStart } from "@/app/lib/sales-report";
import { requireSalesUser } from "../session";
import { readHistoryId, type HistoryFilters } from "./filters";

const pageSize = 20;
const zero = new Prisma.Decimal(0);
const summary = {
  id: true,
  customerName: true,
  createdAt: true,
  status: true,
  paymentStatus: true,
  total: true,
} satisfies Prisma.ordersSelect;

export async function listMyOrders(filters: HistoryFilters, scope: "page" | "export" = "page") {
  const user = await requireSalesUser();
  if (filters.error) {
    return { user, total: 0, page: 1, pages: 1, orders: [], amounts: { sold: zero, paid: zero, due: zero } };
  }

  const start = filters.from ? salesDayStart(filters.from) : undefined;
  const until = filters.to ? salesDayEndExclusive(filters.to) : undefined;
  const where: Prisma.ordersWhereInput = {
    pos_visit_order: { is: { sellerId: user.id } },
    ...(filters.folio !== null && { id: filters.folio }),
  };
  if (start || until) {
    where.createdAt = { ...(start && { gte: start }), ...(until && { lt: until }) };
  }
  if (filters.status === "pendiente") {
    where.OR = [{ status: "pendiente" }, { status: null }];
  } else if (filters.status) {
    where.status = filters.status;
  }

  return prisma.$transaction(async (tx) => {
    const groups = await tx.orders.groupBy({
      by: ["status", "paymentStatus"],
      where,
      _count: { _all: true },
      _sum: { total: true },
    });
    let total = 0;
    let sold = zero;
    let paid = zero;
    for (const group of groups) {
      total += group._count._all;
      const amount = group._sum.total;
      if (group.status === "cancelado" || amount === null) continue;
      sold = sold.plus(amount);
      if (group.paymentStatus === "pagado") paid = paid.plus(amount);
    }

    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = scope === "export" ? 1 : Math.min(filters.requestedPage, pages);
    const orders = await tx.orders.findMany({
      where,
      select: summary,
      orderBy: [{ pos_visit_order: { createdAt: "desc" } }, { id: "desc" }],
      ...(scope === "page" && { skip: (page - 1) * pageSize, take: pageSize }),
    });
    return { user, total, page, pages, orders, amounts: { sold, paid, due: sold.minus(paid) } };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function findVisitOrder(orderId: number, sellerId: number) {
  return prisma.pos_visit_orders.findFirst({
    where: { orderId, sellerId },
    select: {
      notes: true,
      order: {
        select: {
          ...summary,
          customerPhone: true,
          customerEmail: true,
          shippingAddress: true,
          order_items: {
            orderBy: { id: "asc" },
            select: {
              id: true, quantity: true, price: true, subtotal: true,
              products: { select: { name: true, sku: true } },
            },
          },
        },
      },
    },
  });
}

export async function getMyOrder(folio: string) {
  const user = await requireSalesUser();
  const orderId = readHistoryId(folio);
  if (orderId === null) notFound();
  const visit = await findVisitOrder(orderId, user.id);
  if (!visit) notFound();
  return { user, order: visit.order, notes: visit.notes };
}
