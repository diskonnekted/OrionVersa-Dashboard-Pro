import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
};

function toNumber(value: any): number | null {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function pickPrimaryValue(type: any, value: any, sensors: any): number | null {
  const direct = toNumber(value);
  if (!sensors || typeof sensors !== "object") return direct;

  const waterCm = toNumber(sensors.waterCm ?? sensors.water_cm ?? sensors.water ?? sensors.levelCm ?? sensors.level_cm);
  const vibration = toNumber(sensors.vibration ?? sensors.vib ?? sensors.vibrationLevel);
  const tiltDeg = toNumber(sensors.tiltDeg ?? sensors.tilt_deg ?? sensors.tilt ?? sensors.slopeDeg ?? sensors.slope_deg);

  const t = String(type || "").toLowerCase();
  if (t === "flood" && waterCm !== null) return waterCm;
  if (t === "landslide" && tiltDeg !== null) return tiltDeg;
  if (t === "quake" && vibration !== null) return vibration;

  if (waterCm !== null) return waterCm;
  if (tiltDeg !== null) return tiltDeg;
  if (vibration !== null) return vibration;
  return direct;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, type, value, sensors, battery, wifi, cpuTemp, ram } = body;

    if (!id) return NextResponse.json({ error: "Missing ID" }, { status: 400 });

    const existingNode = await prisma.ewsNode.findUnique({
      where: { id },
    });

    let history: any = existingNode ? existingNode.history : [];
    if (typeof history === "string") history = JSON.parse(history);

    const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const primary = pickPrimaryValue(type, value, sensors);
    const nextEntry: any = { time: timeStr, value: primary ?? toNumber(value) ?? 0 };
    if (sensors && typeof sensors === "object") Object.assign(nextEntry, sensors);
    history = [...history.slice(-19), nextEntry];

    await prisma.ewsNode.upsert({
      where: { id },
      update: {
        lastValue: primary ?? toNumber(value) ?? 0,
        battery: battery || 100,
        wifi: wifi || -50,
        cpuTemp: cpuTemp || 40,
        ram: ram || "240KB",
        updatedAt: new Date(),
        history: JSON.stringify(history),
      },
      create: {
        id,
        type: type || "flood",
        lastValue: primary ?? toNumber(value) ?? 0,
        battery: battery || 100,
        wifi: wifi || -50,
        cpuTemp: cpuTemp || 40,
        ram: ram || "240KB",
        history: JSON.stringify(history),
      },
    });

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    console.error("EWS API Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function GET() {
  try {
    const data = await prisma.ewsNode.findMany({
      select: {
        id: true,
        type: true,
        lastValue: true,
        battery: true,
        wifi: true,
        cpuTemp: true,
        ram: true,
        updatedAt: true,
        history: true,
        snapshotUpdatedAt: true,
      },
    });
    const parsedData = (data as any[]).map((n: any) => ({
      ...n,
      history: typeof n.history === "string" ? JSON.parse(n.history) : n.history
    }));
    return NextResponse.json(parsedData, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    console.error("EWS API Error:", e.message);
    return NextResponse.json([], { headers: NO_STORE_HEADERS });
  }
}
