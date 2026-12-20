import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { localDevEnabled, localFeaturesDelete, localFeaturesList, localFeaturesUpsert } from "@/lib/localDevStore";
import { getAdminSession } from "@/lib/session";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function GET(request: Request) {
  const admin = await getAdminSession(request);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const features = await prisma.mapFeature.findMany({
      orderBy: { created_at: 'desc' }
    });
    return NextResponse.json(features, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (localDevEnabled()) return NextResponse.json(localFeaturesList(), { headers: NO_STORE_HEADERS });
    return NextResponse.json({ error: "Gagal mengambil data fitur" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  const admin = await getAdminSession(request);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  let body: any = null;
  let data: any = null;
  let idVal: any = null;
  try {
    body = await request.json();
    const { id, name, category, year, type, geometry, description, icon, color } = body;
    idVal = id;

    if (!name || String(name).trim().length === 0) {
      return NextResponse.json({ error: "Nama wajib diisi." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    data = {
      name, category,
      year: year ? parseInt(String(year)) : null,
      type,
      geometry: typeof geometry === 'string' ? geometry : JSON.stringify(geometry),
      description, icon, color, updated_at: new Date()
    };

    if (id) {
      const feature = await prisma.mapFeature.update({
        where: { id: parseInt(id) },
        data: data
      });
      return NextResponse.json(feature, { headers: NO_STORE_HEADERS });
    } else {
      const feature = await prisma.mapFeature.create({
        data: data
      });
      return NextResponse.json(feature, { headers: NO_STORE_HEADERS });
    }
  } catch (error: any) {
    console.error("Error saving feature:", error);
    const rawMessage = error && typeof (error as any).message === "string" ? String((error as any).message) : "";
    const isDbReachability =
      rawMessage.includes("Can't reach database server") ||
      rawMessage.includes("ECONNREFUSED") ||
      rawMessage.includes("ETIMEDOUT");
    const detail = process.env.NODE_ENV !== "production" ? rawMessage : undefined;
    if (isDbReachability && localDevEnabled()) {
      const next = { ...(data || body || {}), id: idVal ? Number(idVal) : undefined, updated_at: new Date().toISOString() };
      const saved = localFeaturesUpsert(next);
      return NextResponse.json(saved, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: isDbReachability ? "Database tidak bisa diakses. Cek koneksi/ENV database." : `Gagal menyimpan: ${rawMessage || "unknown"}`, detail },
      { status: isDbReachability ? 503 : 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  const admin = await getAdminSession(request);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID tidak ditemukan" }, { status: 400 });
    await prisma.mapFeature.delete({ where: { id: parseInt(id) } });
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const idNum = id ? Number(id) : NaN;
    if (localDevEnabled() && Number.isFinite(idNum)) {
      localFeaturesDelete(idNum);
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ error: "Gagal menghapus fitur" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
