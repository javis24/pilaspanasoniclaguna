import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import SellerManager from "./SellerManager";

export const metadata: Metadata = { title: "Vendedores | Panasonic Store" };

export default async function VendedoresPage() {
  if (!(await getCurrentAdmin())) redirect("/admin/login");

  const sellers = await prisma.users.findMany({
    where: { role: "staff" },
    select: { id: true, name: true, email: true, status: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return <SellerManager sellers={sellers} />;
}
