import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
// Use relative path to avoid alias resolution issues in some environments
import { prisma } from "../../../../lib/prisma";
import { hashPassword, isHashedPassword, verifyPassword } from "../../../../lib/password";
import { buildSessionCookie, createSessionToken, type SessionUser } from "../../../../lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim() === "https";
  return new URL(request.url).protocol === "https:";
}

async function respondWithSession(request: Request, user: SessionUser) {
  const token = await createSessionToken(user);
  const response = NextResponse.json({ success: true, user }, { headers: NO_STORE_HEADERS });
  response.headers.append("set-cookie", buildSessionCookie(token, isSecureRequest(request)));
  return response;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const fallbackUser = process.env.FALLBACK_ADMIN_USERNAME;
    const fallbackPass = process.env.FALLBACK_ADMIN_PASSWORD;

    const matchesFallback = Boolean(
      fallbackUser && fallbackPass && username === fallbackUser && verifyPassword(password, fallbackPass)
    );

    if (matchesFallback) {
      return respondWithSession(request, {
        id: 0,
        username: fallbackUser as string,
        name: "Admin",
        role: "ADMIN",
        authMode: "env",
      });
    }

    let user = null;
    try {
      user = await prisma.user.findUnique({ where: { username } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const isDbUnavailable =
        error instanceof Prisma.PrismaClientInitializationError ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P1001", "P1002", "P1017"].includes(error.code)) ||
        message.includes("Can't reach database server") ||
        message.includes("Environment variable not found") ||
        message.includes("ECONNREFUSED") ||
        message.includes("ETIMEDOUT");
      if (isDbUnavailable) {
        return NextResponse.json(
          { error: "Database tidak bisa diakses" },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
      throw error;
    }

    if (!user || !verifyPassword(password, user.password)) {
      return NextResponse.json(
        { error: "Username atau Password salah" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Upgrade legacy plaintext passwords to scrypt on successful login.
    if (!isHashedPassword(user.password)) {
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: { password: hashPassword(password) },
        });
      } catch (error) {
        console.error("Gagal upgrade hash password:", error);
      }
    }

    return respondWithSession(request, {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      authMode: "db",
    });
  } catch (error) {
    console.error("Auth API Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
