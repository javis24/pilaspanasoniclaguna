import { signRemision } from "@/app/lib/auth";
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
  return Response.json({
    path: "/api/remisiones/" + token,
    email: order.customerEmail,
    phone: order.customerPhone,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
