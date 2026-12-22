import { redirect } from "next/navigation";
import { getCurrentSalesUser } from "@/app/lib/auth";

export async function requireSalesUser() {
  const user = await getCurrentSalesUser();
  if (!user) redirect("/admin/login?destino=ventas");
  return user;
}
