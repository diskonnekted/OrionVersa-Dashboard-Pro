import { NextResponse } from "next/server";
// Use relative path to avoid alias resolution issues in some environments
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();

    const fallbackUser = process.env.FALLBACK_ADMIN_USERNAME;
    const fallbackPass = process.env.FALLBACK_ADMIN_PASSWORD;
    if (fallbackUser && fallbackPass && username === fallbackUser && password === fallbackPass) {
      return NextResponse.json(
        {
          success: true,
          user: {
            id: 0,
            username: fallbackUser,
            name: "Admin",
            role: "ADMIN",
            authMode: "env",
          },
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    let user: any = null;
    try {
      user = await prisma.user.findUnique({
        where: { username }
      });
    } catch (e: any) {
      const msg = e && typeof e.message === "string" ? String(e.message) : "";
      const isDbReachability =
        msg.includes("Can't reach database server") ||
        msg.includes("ECONNREFUSED") ||
        msg.includes("ETIMEDOUT");
      if (isDbReachability && fallbackUser && fallbackPass) {
        if (username === fallbackUser && password === fallbackPass) {
          return NextResponse.json(
            {
              success: true,
              user: {
                id: 0,
                username: fallbackUser,
                name: "Admin",
                role: "ADMIN",
                authMode: "env",
              },
            },
            { headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json({ error: "Database tidak bisa diakses" }, { status: 503, headers: NO_STORE_HEADERS });
      }
      throw e;
    }

    if (!user || user.password !== password) {
      return NextResponse.json({ error: "Username atau Password salah" }, { status: 401, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ 
      success: true, 
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        authMode: "db",
      }
    }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    console.error("Auth API Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
