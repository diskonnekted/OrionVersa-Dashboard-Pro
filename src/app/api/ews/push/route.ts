import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { localDevEnabled, localEwsNodesList, localEwsNodesUpsert } from "@/lib/localDevStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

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
  let idValue = "";
  let typeValue: any = null;
  let valueValue: any = null;
  let sensorsValue: any = null;
  let batteryValue: any = null;
  let wifiValue: any = null;
  let cpuTempValue: any = null;
  let ramValue: any = null;
  try {
    const body = await request.json();
    const { id, type, value, sensors, battery, wifi, cpuTemp, ram } = body;
    idValue = String(id || "").trim();
    typeValue = type;
    valueValue = value;
    sensorsValue = sensors;
    batteryValue = battery;
    wifiValue = wifi;
    cpuTempValue = cpuTemp;
    ramValue = ram;

    if (!idValue) return NextResponse.json({ error: "Missing ID" }, { status: 400, headers: NO_STORE_HEADERS });

    let existingNode: any = null;
    try {
      existingNode = await prisma.ewsNode.findUnique({ where: { id: idValue } });
    } catch (e: any) {
      const msg = e && typeof e.message === "string" ? e.message : "";
      const isDbReachability = msg.includes("Can't reach database server") || msg.includes("ECONNREFUSED") || msg.includes("ETIMEDOUT");
      if (!isDbReachability || !localDevEnabled()) throw e;
    }

    if (!existingNode && localDevEnabled()) {
      existingNode = localEwsNodesList().find((n: any) => String(n?.id) === idValue) || null;
    }

    let history: any = existingNode ? existingNode.history : [];
    if (typeof history === "string") history = JSON.parse(history);

    const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const primary = pickPrimaryValue(typeValue, valueValue, sensorsValue);
    const nextEntry: any = { time: timeStr, value: primary ?? toNumber(valueValue) ?? 0 };
    if (sensorsValue && typeof sensorsValue === "object") Object.assign(nextEntry, sensorsValue);
    history = [...history.slice(-19), nextEntry];

    try {
      await prisma.ewsNode.upsert({
        where: { id: idValue },
        update: {
          lastValue: primary ?? toNumber(valueValue) ?? 0,
          battery: batteryValue || 100,
          wifi: wifiValue || -50,
          cpuTemp: cpuTempValue || 40,
          ram: ramValue || "240KB",
          updatedAt: new Date(),
          history: JSON.stringify(history),
        },
        create: {
          id: idValue,
          type: typeValue || "flood",
          lastValue: primary ?? toNumber(valueValue) ?? 0,
          battery: batteryValue || 100,
          wifi: wifiValue || -50,
          cpuTemp: cpuTempValue || 40,
          ram: ramValue || "240KB",
          history: JSON.stringify(history),
        },
      });
    } catch (e: any) {
      const msg = e && typeof e.message === "string" ? e.message : "";
      const isDbReachability = msg.includes("Can't reach database server") || msg.includes("ECONNREFUSED") || msg.includes("ETIMEDOUT");
      if (isDbReachability && localDevEnabled()) {
        localEwsNodesUpsert({
          id: idValue,
          type: typeValue || "flood",
          lastValue: primary ?? toNumber(valueValue) ?? 0,
          battery: batteryValue || 100,
          wifi: wifiValue || -50,
          cpuTemp: cpuTempValue || 40,
          ram: ramValue || "240KB",
          updatedAt: new Date().toISOString(),
          history,
        });
      } else {
        throw e;
      }
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    console.error("EWS API Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const summary = searchParams.get("summary") === "1";
    const data = await prisma.ewsNode.findMany({
      select: summary
        ? {
            id: true,
            type: true,
            lastValue: true,
            updatedAt: true,
          }
        : {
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
    if (summary) return NextResponse.json(data, { headers: NO_STORE_HEADERS });
    const parsedData = (data as any[]).map((n: any) => ({ ...n, history: typeof n.history === "string" ? JSON.parse(n.history) : n.history }));
    return NextResponse.json(parsedData, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    console.error("EWS API Error:", e.message);
    if (localDevEnabled()) {
      const { searchParams } = new URL(request.url);
      const summary = searchParams.get("summary") === "1";
      const local = localEwsNodesList();
      if (summary) {
        return NextResponse.json(
          local.map((n: any) => ({ id: n?.id, type: n?.type, lastValue: n?.lastValue, updatedAt: n?.updatedAt })),
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(local, { headers: NO_STORE_HEADERS });
    }
    return NextResponse.json([], { headers: NO_STORE_HEADERS });
  }
}
