import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { localDevEnabled } from "@/lib/localDevStore";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function GET() {
  const env = {
    hasPrismaUrl: Boolean(process.env.orionpro_PRISMA_DATABASE_URL),
    hasDirectUrl: Boolean(process.env.orionpro_POSTGRES_URL),
    nodeEnv: process.env.NODE_ENV || "",
    localDevStore: localDevEnabled(),
  };
  try {
    await prisma.ews_stations.count();
    return NextResponse.json({ ok: true, db: "up", env }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    const message = e && typeof e.message === "string" ? e.message : "unknown";
    return NextResponse.json({ ok: false, db: "down", env, message }, { status: 503, headers: NO_STORE_HEADERS });
  }
}

