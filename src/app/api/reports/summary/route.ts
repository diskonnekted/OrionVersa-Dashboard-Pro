import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const revalidate = 10;
export const runtime = "nodejs";

const CACHE_HEADERS = {
  "cache-control": "public, s-maxage=10, stale-while-revalidate=60",
} as const;

export async function GET() {
  try {
    const reports = await prisma.publicReport.findMany({
      select: {
        id: true,
        type: true,
        status: true,
        isValidated: true,
        timestamp: true,
      },
      orderBy: { timestamp: "desc" },
      take: 500,
    });

    return NextResponse.json(reports, { headers: CACHE_HEADERS });
  } catch {
    return NextResponse.json([], { headers: CACHE_HEADERS });
  }
}

