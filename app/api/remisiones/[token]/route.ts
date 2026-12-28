import { verifyRemision } from "@/app/lib/auth";
import { remisionResponse } from "@/app/lib/remision";
import { findVisitOrder } from "@/app/ventas/historial/data";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const access = await verifyRemision((await params).token);
  const visit = access && await findVisitOrder(access.orderId, access.sellerId);
  if (!visit) {
    return new Response("La nota de remisión no está disponible. Solicita un nuevo enlace a tu vendedor.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }
  return remisionResponse(visit.order, false);
}
