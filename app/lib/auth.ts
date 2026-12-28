import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/app/lib/prisma";

const COOKIE_NAME = "admin_token";
type OperatorRole = "admin" | "staff";
type SellerCredentials = { password: string; updatedAt: Date };

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET no está configurado en .env");
  }

  return new TextEncoder().encode(secret);
}

function sellerSessionVersion(secret: Uint8Array, credentials: SellerCredentials) {
  return createHmac("sha256", secret)
    .update("seller-session:" + credentials.updatedAt.toISOString() + ":" + credentials.password)
    .digest("base64url");
}

// A customer link must never be accepted as an operator session.
function remisionKey() {
  return createHmac("sha256", getJwtSecret()).update("pos-remision-v1").digest();
}

export async function signRemision(orderId: number, sellerId: number) {
  return new SignJWT({ orderId, sellerId })
    .setProtectedHeader({ alg: "HS256", typ: "remision+jwt" })
    .setAudience("remision")
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(remisionKey());
}

export async function verifyRemision(token: string) {
  const result = await jwtVerify(token, remisionKey(), {
    algorithms: ["HS256"], audience: "remision", typ: "remision+jwt", requiredClaims: ["exp"],
  }).catch(() => null);
  const orderId = result?.payload.orderId;
  const sellerId = result?.payload.sellerId;
  if (typeof orderId !== "number" || !Number.isSafeInteger(orderId) || orderId < 1 ||
      typeof sellerId !== "number" || !Number.isSafeInteger(sellerId) || sellerId < 1) return null;
  return { orderId, sellerId };
}

export async function createOperatorToken(payload: {
  id: number;
  email: string;
  name: string;
  role: OperatorRole;
}, credentials: SellerCredentials) {
  const secret = getJwtSecret();
  return await new SignJWT({
    ...payload,
    ...(payload.role === "staff" && { sellerVersion: sellerSessionVersion(secret, credentials) }),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secret);
}

async function getCurrentOperator(requiredRole?: OperatorRole) {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const secret = getJwtSecret();
  const payload = await jwtVerify(token, secret, { algorithms: ["HS256"] })
    .then((result) => result.payload)
    .catch(() => null);
  const id = payload?.id;
  const role = payload?.role;
  if (
    typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 ||
    (role !== "admin" && role !== "staff") || (requiredRole && role !== requiredRole) ||
    typeof payload?.email !== "string"
  ) {
    return null;
  }

  const user = await prisma.users.findFirst({
    where: {
      id,
      role,
      email: payload.email,
      status: "activo",
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      password: role === "staff",
      updatedAt: role === "staff",
    },
  });
  if (!user || (role === "staff" && payload.sellerVersion !== sellerSessionVersion(secret, user))) {
    return null;
  }
  return { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status };
}

export function getCurrentAdmin() {
  return getCurrentOperator("admin");
}

export function getCurrentSalesUser() {
  return getCurrentOperator();
}

export async function setOperatorCookie(token: string) {
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function removeAdminCookie() {
  const cookieStore = await cookies();

  cookieStore.delete(COOKIE_NAME);
}
