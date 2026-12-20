import { NextResponse } from "next/server";
import { localDevicesDelete, localDevicesList, localDevicesUpsert } from "@/lib/localDevStore";
import { getAdminSession } from "@/lib/session";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function GET() {
  try {
    const devices = localDevicesList();
    return NextResponse.json(devices, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error("Error fetching devices:", error.message);
    return NextResponse.json({ error: "Gagal mengambil data perangkat", detail: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  const admin = await getAdminSession(request);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const body = await request.json();
    const { id, name, location, sensor_code, type, status, latitude, longitude, description } = body;
    const lat = Number(latitude);
    const lng = Number(longitude);
    
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Koordinat tidak valid. Tentukan lokasi di peta." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (!name || String(name).trim().length === 0) {
      return NextResponse.json({ error: "Nama perangkat wajib diisi." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const payload = {
      id: id ? Number(id) : undefined,
      name,
      location,
      sensor_code,
      type,
      status: status || "aktif",
      latitude: lat,
      longitude: lng,
      description
    };

    const saved = localDevicesUpsert(payload);
    return NextResponse.json(saved, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error("Error saving device:", error.message);
    return NextResponse.json({ error: "Gagal menyimpan data perangkat", detail: error.message }, { status: 500, headers: NO_STORE_HEADERS });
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
    
    const idNum = Number(id);
    if (!Number.isFinite(idNum)) {
      return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
    }
    
    localDevicesDelete(idNum);
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error: any) {
    console.error("Error deleting device:", error.message);
    return NextResponse.json({ error: "Gagal menghapus perangkat", detail: error.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

