import type { Metadata } from "next";
import { requireSalesUser } from "./session";
import SalesDesk from "./SalesDesk";

export const metadata: Metadata = { title: "Punto de venta | Pilas Panasonic Laguna" };

export default async function SalesPage() {
  const user = await requireSalesUser();

  return <SalesDesk sellerName={user.name} isAdmin={user.role === "admin"} />;
}
