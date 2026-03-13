import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { localDevEnabled, localDevicesDelete, localDevicesList, localDevicesUpsert } from "@/lib/localDevStore";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function GET() {
  try {
    const devices = await prisma.ews_stations.findMany({
      orderBy: { updated_at: 'desc' }
    });
    return NextResponse.json(devices, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (localDevEnabled()) return NextResponse.json(localDevicesList(), { headers: NO_STORE_HEADERS });
    return NextResponse.json({ error: "Gagal mengambil data perangkat" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  let body: any = null;
  let lat = NaN;
  let lng = NaN;
  try {
    body = await request.json();
    const { id, name, location, sensor_code, type, status, latitude, longitude, description } = body;
    lat = Number(latitude);
    lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Koordinat tidak valid. Tentukan lokasi di peta." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (!name || String(name).trim().length === 0) {
      return NextResponse.json({ error: "Nama perangkat wajib diisi." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    if (id) {
      const device = await prisma.ews_stations.update({
        where: { id: parseInt(id) },
        data: {
          name, location, sensor_code, type, status,
          latitude: lat,
          longitude: lng,
          description, updated_at: new Date()
        }
      });
      return NextResponse.json(device, { headers: NO_STORE_HEADERS });
    } else {
      const device = await prisma.ews_stations.create({
        data: {
          name, location, sensor_code, type,
          status: status || "aktif",
          latitude: lat,
          longitude: lng,
          description
        }
      });
      return NextResponse.json(device, { headers: NO_STORE_HEADERS });
    }
  } catch (error) {
    console.error("Error saving device:", error);
    const rawMessage = error && typeof (error as any).message === "string" ? String((error as any).message) : "";
    const isDbReachability =
      rawMessage.includes("Can't reach database server") ||
      rawMessage.includes("ECONNREFUSED") ||
      rawMessage.includes("ETIMEDOUT");
    const detail = process.env.NODE_ENV !== "production" ? rawMessage : undefined;
    if (isDbReachability && localDevEnabled()) {
      const safePayload = { ...(body || {}), latitude: Number.isFinite(lat) ? lat : body?.latitude, longitude: Number.isFinite(lng) ? lng : body?.longitude };
      const saved = localDevicesUpsert({ ...safePayload, updated_at: new Date().toISOString() });
      return NextResponse.json(saved, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(
      { error: isDbReachability ? "Database tidak bisa diakses. Cek koneksi/ENV database." : "Gagal menyimpan data perangkat", detail },
      { status: isDbReachability ? 503 : 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID tidak ditemukan" }, { status: 400 });
    await prisma.ews_stations.delete({ where: { id: parseInt(id) } });
    return NextResponse.json({ success: true });
  } catch (error) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const idNum = id ? Number(id) : NaN;
    if (localDevEnabled() && Number.isFinite(idNum)) {
      localDevicesDelete(idNum);
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ error: "Gagal menghapus perangkat" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
