import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSalesUser } from "@/app/lib/auth";
import { createCustomer, createVisitOrder, PosError, searchCustomers, searchProducts } from "@/app/lib/pos";

async function respond(request: NextRequest, work: (sellerId: number) => Promise<NextResponse>) {
  try {
    const user = await getCurrentSalesUser();
    if (!user) throw new PosError("Inicia sesión como vendedor o administrador para continuar.", 401);
    if (request.method === "POST" && !request.headers.get("content-type")?.startsWith("application/json")) {
      throw new PosError("Se esperaba una solicitud JSON.", 415);
    }
    const response = await work(user.id);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    if (error instanceof PosError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ message: "La solicitud no es válida." }, { status: 400 });
    }
    console.error("Error en ventas:", error);
    return NextResponse.json({ message: "No se pudo completar la operación. Intenta de nuevo." }, { status: 500 });
  }
}

export function GET(request: NextRequest) {
  return respond(request, async () => {
    const query = request.nextUrl.searchParams;
    const term = (query.get("q") ?? "").trim().slice(0, 120);
    switch (query.get("resource")) {
      case "customers":
        return NextResponse.json({ results: await searchCustomers(term) });
      case "products":
        return NextResponse.json({ results: await searchProducts(term) });
      default:
        throw new PosError("Recurso no válido.");
    }
  });
}

export function POST(request: NextRequest) {
  return respond(request, async (sellerId) => {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new PosError("Solicitud no válida.");
    switch (body.action) {
      case "customer": {
        const result = await createCustomer(body);
        return NextResponse.json(result, { status: result.created ? 201 : 200 });
      }
      case "order": {
        const result = await createVisitOrder(body, sellerId);
        return NextResponse.json(result, { status: result.created ? 201 : 200 });
      }
      default:
        throw new PosError("Operación no válida.");
    }
  });
}
