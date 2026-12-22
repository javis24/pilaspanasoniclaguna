import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Prisma } from "@prisma/client";
import { createVisitOrder } from "../app/lib/pos";

const requestId = "9be6118d-5c2b-4412-ae57-4f4f2e4067d4";
const capture = {
  requestId,
  customerId: 3,
  address: "Calle de prueba 123",
  notes: "Entregar por la tarde",
  items: [{ id: 7, quantity: 3, price: 1 }],
};

function mockDatabase(t: TestContext, stock = 5) {
  const saved = { id: 20, total: new Prisma.Decimal("59.97") };
  let recorded = false;
  const findUnique = t.mock.fn(async () => (
    recorded ? { sellerId: 4, order: saved } : null
  ));
  const create = t.mock.fn(async ({ data }: { data: Prisma.ordersUncheckedCreateInput }) => {
    recorded = true;
    return { id: saved.id, total: data.total };
  });
  const tx = {
    pos_customers: { findUnique: async () => ({ id: 3, name: "Cliente", phone: "5550100000", email: null, userId: 9 }) },
    products: { findMany: async () => [
      { id: 7, name: "Pilas AA", price: new Prisma.Decimal(25), discountPrice: new Prisma.Decimal("19.99"), stock },
    ] },
    orders: { create },
  } as unknown as Prisma.TransactionClient;
  const transaction = t.mock.fn(async (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx));
  const db = { $transaction: transaction, pos_visit_orders: { findUnique } } as unknown as
    NonNullable<Parameters<typeof createVisitOrder>[2]>;
  return { db, create, transaction };
}

test("Prisma guarda una visita con precios del catálogo y devuelve el mismo folio en un reintento", async (t) => {
  const { db, create, transaction } = mockDatabase(t);
  const first = await createVisitOrder(capture, 4, db);
  assert.deepEqual(first, { receipt: { id: 20, totalCents: 5997 }, created: true });
  assert.deepEqual(await createVisitOrder(capture, 4, db), { receipt: first.receipt, created: false });
  await assert.rejects(createVisitOrder(capture, 5, db), { status: 409 });

  assert.equal(transaction.mock.callCount(), 1);
  assert.equal(create.mock.callCount(), 1);
  const { data } = create.mock.calls[0].arguments[0];
  assert.equal(String(data.total), "59.97");
  assert.equal(data.userId, 9);
  assert.equal(data.status, "pendiente");
  assert.equal(data.paymentStatus, "pendiente");
  assert.equal(data.paymentMethod, "visita");
  const visit = data.pos_visit_order?.create;
  assert.equal(visit?.requestId, requestId);
  assert.equal(visit?.sellerId, 4);
  assert.equal(visit?.customerId, 3);
  assert.equal(visit?.notes, capture.notes);
  const rows = data.order_items?.createMany?.data;
  assert(Array.isArray(rows));
  assert.deepEqual(rows.map(({ productId, quantity, price, subtotal }) => ({
    productId, quantity, price: String(price), subtotal: String(subtotal),
  })), [{ productId: 7, quantity: 3, price: "19.99", subtotal: "59.97" }]);
});

test("Prisma rechaza un pedido que supera existencias sin crear partidas ni folio", async (t) => {
  const { db, create } = mockDatabase(t, 2);
  await assert.rejects(createVisitOrder(capture, 4, db), { status: 409 });
  assert.equal(create.mock.callCount(), 0);
});
