import { NextResponse } from "next/server";
import { localEwsNodesList, localEwsNodesUpsert } from "@/lib/localDevStore";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
};

// Direct file write for debugging
const STORE_PATH = path.join(process.cwd(), ".localdata", "store.json");

function ensureDir() {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function directWriteLog(message: string) {
  ensureDir();
  const logPath = path.join(process.cwd(), ".localdata", "ews-post.log");
  const timestamp = new Date().toISOString();
  fs.appendFileSync(logPath, `[${timestamp}] ${message}\n`);
}

export async function POST(request: Request) {
  directWriteLog("POST request received");
  
  try {
    const body = await request.json();
    directWriteLog(`Body: ${JSON.stringify(body)}`);
    
    const id = String(body?.id || "").trim();
    if (!id) {
      directWriteLog("Missing ID");
      return NextResponse.json({ error: "Missing ID" }, { status: 400, headers: NO_STORE_HEADERS });
    }
    
    const value = Number(body?.value ?? 0);
    const historyEntry = {
      time: new Date().toLocaleTimeString("id-ID"),
      value: value
    };
    
    // Read current store
    ensureDir();
    let store: any = { devices: [], features: [], reports: [], ewsNodes: [] };
    if (fs.existsSync(STORE_PATH)) {
      store = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
    }
    
    // Find or create node
    let nodeIndex = store.ewsNodes.findIndex((n: any) => n.id === id);
    if (nodeIndex < 0) {
      store.ewsNodes.unshift({
        id,
        type: body?.type || "flood",
        lastValue: value,
        battery: body?.battery || 100,
        wifi: body?.wifi || -50,
        cpuTemp: body?.cpuTemp || 40,
        ram: body?.ram || "240KB",
        history: [],
        updatedAt: new Date().toISOString()
      });
      nodeIndex = 0;
    }
    
    // Update node
    const node = store.ewsNodes[nodeIndex];
    node.lastValue = value;
    node.battery = body?.battery || 100;
    node.wifi = body?.wifi || -50;
    node.updatedAt = new Date().toISOString();
    node.history = [...(node.history || []).slice(-19), historyEntry];
    
    // Write back
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
    directWriteLog(`Saved: ${id} = ${value}, history: ${node.history.length}`);
    
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    directWriteLog(`Error: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const summary = searchParams.get("summary") === "1";
    
    // Always read from local store
    const STORE_PATH = path.join(process.cwd(), ".localdata", "store.json");
    let store: any = { devices: [], features: [], reports: [], ewsNodes: [] };
    if (fs.existsSync(STORE_PATH)) {
      store = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
    }
    
    const local = store.ewsNodes || [];
    
    if (summary) {
      return NextResponse.json(
        local.map((n: any) => ({ id: n?.id, type: n?.type, lastValue: n?.lastValue, updatedAt: n?.updatedAt })),
        { headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(local, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    return NextResponse.json([], { headers: NO_STORE_HEADERS });
  }
}
