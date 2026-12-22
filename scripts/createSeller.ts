import "dotenv/config";
import { Prisma } from "@prisma/client";
import { prisma } from "../app/lib/prisma";
import { createSeller, SellerInputError } from "../app/lib/sellers";

async function main() {
  const [, , email, ...nameParts] = process.argv;
  try {
    const seller = await createSeller(nameParts.join(" "), email);
    console.log("Vendedor creado:", seller.email);
    console.log("Contraseña:", seller.password);
  } catch (error) {
    if (error instanceof SellerInputError) {
      console.error('Uso: npm run pos:vendedor -- correo@ejemplo.com "Nombre del vendedor"');
    } else {
      console.error(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
        ? "Ya existe un usuario con ese correo."
        : "No se pudo crear el vendedor. Revisa la conexión y la tabla de usuarios.");
    }
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
