import { signRemision } from "@/app/lib/auth";
import { formatMx } from "@/app/lib/pos-types";
import { remisionResponse } from "@/app/lib/remision";
import { getMyOrder } from "@/app/ventas/historial/data";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const { order } = await getMyOrder((await params).id);
  return remisionResponse(order, new URL(request.url).searchParams.has("descargar"));
}

export async function POST(_request: Request, { params }: Context) {
  const { order, user } = await getMyOrder((await params).id);
  const token = await signRemision(order.id, user.id);
  const products = order.order_items.map(({ quantity, products, price, subtotal }) => [
    `• ${quantity} × ${products.name.replace(/\s+/g, " ").trim()}`,
    `  Precio unitario: ${formatMx(Number(price))}`,
    `  Subtotal: ${formatMx(Number(subtotal))}`,
  ].join("\n"));
  const whatsappText = [
    `Hola, te comparto el pedido #${order.id} de Pilas Panasonic Laguna.`,
    "",
    "*Productos*",
    products.join("\n\n"),
    "",
    `*Total del pedido: ${formatMx(Number(order.total))} MXN*`,
  ].join("\n");

  return Response.json({
    path: "/api/remisiones/" + token,
    email: order.customerEmail,
    phone: order.customerPhone,
    whatsappText,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
