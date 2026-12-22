import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export class SellerInputError extends Error {}

export function sellerProfile(nameValue: unknown, emailValue: unknown) {
  const name = typeof nameValue === "string" ? nameValue.trim() : "";
  const email = typeof emailValue === "string" ? emailValue.trim().toLowerCase() : "";
  if (!name || name.length > 255) {
    throw new SellerInputError("Escribe un nombre de hasta 255 caracteres.");
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new SellerInputError("Escribe un correo electrónico válido.");
  }
  return { name, email };
}

export async function generateSellerPassword() {
  const password = randomBytes(18).toString("base64url");
  return { password, hash: await bcrypt.hash(password, 12) };
}

export async function createSeller(name: unknown, email: unknown) {
  const profile = sellerProfile(name, email);
  const { password, hash } = await generateSellerPassword();
  const now = new Date();
  const seller = await prisma.users.create({
    data: {
      ...profile,
      uuid: randomUUID(),
      password: hash,
      role: "staff",
      status: "activo",
      createdAt: now,
      updatedAt: now,
    },
    select: { email: true },
  });
  return { email: seller.email, password };
}
