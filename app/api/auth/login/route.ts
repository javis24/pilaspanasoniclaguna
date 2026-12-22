import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/app/lib/prisma";
import { createOperatorToken, setOperatorCookie } from "@/app/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const { email, password, destination } = body ?? {};

    if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
      return NextResponse.json(
        {
          ok: false,
          message: "Correo y contraseña son obligatorios",
        },
        { status: 400 }
      );
    }

    const operator = await prisma.users.findFirst({
      where: {
        email: email.trim(),
        role: { in: ["admin", "staff"] },
        status: "activo",
      },
    });

    if (!operator || (operator.role !== "admin" && operator.role !== "staff")) {
      return NextResponse.json(
        {
          ok: false,
          message: "Credenciales incorrectas",
        },
        { status: 401 }
      );
    }

    const isValidPassword = await bcrypt.compare(password, operator.password);

    if (!isValidPassword) {
      return NextResponse.json(
        {
          ok: false,
          message: "Credenciales incorrectas",
        },
        { status: 401 }
      );
    }

    const token = await createOperatorToken({
      id: operator.id,
      email: operator.email,
      name: operator.name,
      role: operator.role,
    }, operator);

    await setOperatorCookie(token);

    return NextResponse.json({
      ok: true,
      message: "Inicio de sesión correcto",
      redirectTo: operator.role === "staff" || destination === "ventas" ? "/ventas" : "/dashboard",
      ...(operator.role === "admin" && {
        admin: { id: operator.id, name: operator.name, email: operator.email, role: operator.role },
      }),
    });
  } catch (error) {
    console.error("Error en login:", error);

    return NextResponse.json(
      {
        ok: false,
        message: "Error al iniciar sesión",
      },
      { status: 500 }
    );
  }
}
