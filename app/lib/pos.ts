import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";
import type { PosCustomerMatch, PosProduct, PosReceipt } from "@/app/lib/pos-types";

export class PosError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const customerContact = {
  id: true, name: true, phone: true, email: true, address: true,
} satisfies Prisma.pos_customersSelect;

const catalogFields = {
  id: true, name: true, sku: true, image: true, price: true, discountPrice: true, stock: true,
} satisfies Prisma.productsSelect;

function readText(value: unknown, max: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.trim().length > max) {
    throw new PosError("Revisa la longitud de los campos.");
  }
  return value.trim();
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

function isUniqueConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function contains(term: string) {
  return { contains: term.replace(/[\\%_]/g, "\\$&") };
}

function productPrice(product: { price: Prisma.Decimal; discountPrice: Prisma.Decimal | null }) {
  return product.discountPrice?.gt(0) ? product.discountPrice : product.price;
}

function catalogImage(image: string | null) {
  if (!image || image.startsWith("//")) return null;
  if (image.startsWith("/")) return image;
  if (/^https:\/\/[a-z\d-]+\.public\.blob\.vercel-storage\.com\//i.test(image)) return image;
  return image.includes(":") ? null : "/" + image;
}

export async function searchProducts(term: string): Promise<PosProduct[]> {
  const products = await prisma.products.findMany({
    where: {
      status: "activo",
      ...(term && { OR: [{ name: contains(term) }, { sku: contains(term) }] }),
    },
    select: catalogFields,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 24,
  });
  return products.map(({ price, discountPrice, ...product }) => ({
    ...product,
    image: catalogImage(product.image),
    priceCents: productPrice({ price, discountPrice }).mul(100).toNumber(),
  }));
}

export async function searchCustomers(term: string): Promise<PosCustomerMatch[]> {
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, "");
  const matches = [
    { name: contains(term) },
    { email: contains(term) },
    ...(digits.length >= 2 ? [{ phone: contains(digits) }, { phone: contains(term) }] : []),
  ];
  const orderBy = [{ name: "asc" }, { id: "asc" }] satisfies Prisma.usersOrderByWithRelationInput[];
  const [customers, accounts] = await Promise.all([
    prisma.pos_customers.findMany({ where: { OR: matches }, select: customerContact, orderBy, take: 20 }),
    prisma.users.findMany({
      where: { role: "cliente", status: "activo", pos_customer: null, OR: matches },
      select: { id: true, name: true, phone: true, email: true },
      orderBy,
      take: 20,
    }),
  ]);
  const knownPhones = new Set(customers.map((customer) => customer.phone));
  const accountMatches: PosCustomerMatch[] = accounts.flatMap((account) => {
    const phone = account.phone?.replace(/\D/g, "") ?? "";
    if (knownPhones.has(phone)) return [];
    return [{ ...account, phone, address: null, account: true }];
  });
  return [...customers, ...accountMatches].slice(0, 20);
}

export async function createCustomer(body: Record<string, unknown>) {
  const name = readText(body.name, 120);
  const enteredPhone = readText(body.phone, 32);
  const phone = enteredPhone.replace(/\D/g, "");
  const email = readText(body.email, 254).toLowerCase();
  const address = readText(body.address, 500);
  if (name.length < 2 || !/^[+\d()\s.-]+$/.test(enteredPhone) || !/^\d{10,15}$/.test(phone)) {
    throw new PosError("Escribe un nombre y un teléfono de 10 a 15 dígitos.");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new PosError("Revisa el correo electrónico.");
  }

  let userId: number | null = null;
  if (body.accountId !== undefined) {
    if (!isId(body.accountId)) throw new PosError("La cuenta de cliente no es válida.");
    const account = await prisma.users.findFirst({
      where: { id: body.accountId, role: "cliente", status: "activo" },
      select: { id: true },
    });
    if (!account) throw new PosError("La cuenta ya no está disponible.", 404);
    userId = account.id;
  }

  const now = new Date();
  try {
    const customer = await prisma.pos_customers.create({
      data: { name, phone, email: email || null, address: address || null, userId, createdAt: now, updatedAt: now },
      select: customerContact,
    });
    return { customer, created: true };
  } catch (error) {
    if (isUniqueConflict(error)) {
      const byAccount = userId === null ? null : await prisma.pos_customers.findUnique({
        where: { userId }, select: customerContact,
      });
      const existing = byAccount ?? await prisma.pos_customers.findUnique({
        where: { phone }, select: customerContact,
      });
      if (existing) return { customer: existing, created: false };
    }
    throw error;
  }
}

type VisitDatabase = Pick<typeof prisma, "$transaction" | "pos_visit_orders">;

async function findReceipt(db: VisitDatabase, requestId: string, sellerId: number): Promise<PosReceipt | null> {
  const visit = await db.pos_visit_orders.findUnique({
    where: { requestId },
    select: { sellerId: true, order: { select: { id: true, total: true } } },
  });
  if (!visit) return null;
  if (visit.sellerId !== sellerId) throw new PosError("El folio de captura ya se usó.", 409);
  return { id: visit.order.id, totalCents: visit.order.total.mul(100).toNumber() };
}

export async function createVisitOrder(body: Record<string, unknown>, sellerId: number, db: VisitDatabase = prisma) {
  const requestId = readText(body.requestId, 36).toLowerCase();
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(requestId)) {
    throw new PosError("La referencia de captura es inválida.");
  }

  const existing = await findReceipt(db, requestId, sellerId);
  if (existing) return { receipt: existing, created: false };

  const customerId = body.customerId;
  if (!isId(customerId)) throw new PosError("Selecciona un cliente.");
  const address = readText(body.address, 500);
  const notes = readText(body.notes, 1000);
  if (!address) throw new PosError("Escribe una dirección de entrega.");
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) {
    throw new PosError("Agrega entre 1 y 100 productos.");
  }

  const quantities = new Map<number, number>();
  for (const item of body.items) {
    const id: unknown = item?.id;
    const quantity: unknown = item?.quantity;
    if (!isId(id) || !isId(quantity) || quantity > 999 || quantities.has(id)) {
      throw new PosError("Revisa los productos y sus cantidades.");
    }
    quantities.set(id, quantity);
  }

  try {
    const receipt = await db.$transaction(async (tx) => {
      const customer = await tx.pos_customers.findUnique({ where: { id: customerId } });
      if (!customer) throw new PosError("El cliente ya no está disponible.", 404);
      const products = await tx.products.findMany({
        where: { id: { in: [...quantities.keys()] }, status: "activo" },
        select: catalogFields,
      });
      if (products.length !== quantities.size) {
        throw new PosError("Hay productos que ya no están disponibles.", 409);
      }

      const now = new Date();
      let total = new Prisma.Decimal(0);
      const lines = products.map((product) => {
        const quantity = quantities.get(product.id)!;
        if (quantity > product.stock) throw new PosError("Existencias insuficientes para " + product.name + ".", 409);
        const price = productPrice(product);
        if (price.lte(0)) throw new PosError("No hay un precio válido para " + product.name + ".", 409);
        const subtotal = price.mul(quantity);
        total = total.plus(subtotal);
        return { uuid: randomUUID(), productId: product.id, quantity, price, subtotal, createdAt: now, updatedAt: now };
      });
      if (total.gt("99999999.99")) throw new PosError("El total del pedido supera el importe permitido.");

      const order = await tx.orders.create({
        data: {
          uuid: randomUUID(),
          userId: customer.userId,
          customerName: customer.name,
          customerPhone: customer.phone,
          customerEmail: customer.email,
          shippingAddress: address,
          total,
          status: "pendiente",
          paymentStatus: "pendiente",
          paymentMethod: "visita",
          createdAt: now,
          updatedAt: now,
          order_items: { createMany: { data: lines } },
          pos_visit_order: {
            create: { requestId, sellerId, customerId, notes: notes || null, createdAt: now, updatedAt: now },
          },
        },
        select: { id: true, total: true },
      });
      return { id: order.id, totalCents: order.total.mul(100).toNumber() };
    });
    return { receipt, created: true };
  } catch (error) {
    if (isUniqueConflict(error)) {
      const receipt = await findReceipt(db, requestId, sellerId);
      if (receipt) return { receipt, created: false };
    }
    throw error;
  }
}
