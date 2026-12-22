"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { createSeller, generateSellerPassword, SellerInputError, sellerProfile } from "@/app/lib/sellers";

export type SellerActionState = {
  error?: string;
  message?: string;
  credentials?: { email: string; password: string };
};

export async function manageSeller(_previous: SellerActionState, formData: FormData): Promise<SellerActionState> {
  try {
    if (!(await getCurrentAdmin())) return { error: "Tu sesión de administrador ya no está activa." };

    const operation = formData.get("operation");
    if (operation === "create") {
      const credentials = await createSeller(formData.get("name"), formData.get("email"));
      revalidatePath("/dashboard/vendedores");
      return { message: "Cuenta de vendedor creada.", credentials };
    }
    if (operation !== "update" && operation !== "reset") {
      return { error: "Selecciona una acción válida." };
    }

    const idField = formData.get("sellerId");
    const id = typeof idField === "string" && /^\d+$/.test(idField) ? Number(idField) : 0;
    if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
      return { error: "Selecciona un vendedor válido." };
    }

    const where = { id, role: "staff" } as const;
    if (operation === "reset") {
      const { password, hash } = await generateSellerPassword();
      const seller = await prisma.users.update({
        where,
        data: { password: hash, updatedAt: new Date() },
        select: { email: true },
      });
      revalidatePath("/dashboard/vendedores");
      return { message: "Contraseña restablecida.", credentials: { email: seller.email, password } };
    }

    const status = formData.get("status");
    if (status !== "activo" && status !== "inactivo") {
      return { error: "Selecciona un estado válido." };
    }
    const profile = sellerProfile(formData.get("name"), formData.get("email"));
    await prisma.users.update({
      where,
      data: { ...profile, status, updatedAt: new Date() },
      select: { id: true },
    });
    revalidatePath("/dashboard/vendedores");
    return { message: "Cambios guardados." };
  } catch (error) {
    if (error instanceof SellerInputError) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { error: "Ya existe una cuenta con ese correo." };
      if (error.code === "P2025") return { error: "La cuenta de vendedor ya no está disponible." };
    }
    console.error("Error al administrar vendedores.", error instanceof Error ? error.name : "Error");
    return { error: "No se pudo guardar el cambio. Intenta de nuevo." };
  }
}
