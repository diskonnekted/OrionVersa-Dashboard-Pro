import fs from "fs";
import path from "path";

type LocalStoreShape = {
  devices: any[];
  features: any[];
  reports: any[];
  ewsNodes: any[];
};

const STORE_PATH = path.join(process.cwd(), ".localdata", "store.json");

function ensureDir() {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readStore(): LocalStoreShape {
  ensureDir();
  if (!fs.existsSync(STORE_PATH)) return { devices: [], features: [], reports: [], ewsNodes: [] };
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const json = JSON.parse(raw);
    return {
      devices: Array.isArray(json?.devices) ? json.devices : [],
      features: Array.isArray(json?.features) ? json.features : [],
      reports: Array.isArray(json?.reports) ? json.reports : [],
      ewsNodes: Array.isArray(json?.ewsNodes) ? json.ewsNodes : [],
    };
  } catch {
    return { devices: [], features: [], reports: [], ewsNodes: [] };
  }
}

function writeStore(next: LocalStoreShape) {
  ensureDir();
  fs.writeFileSync(STORE_PATH, JSON.stringify(next));
}

function nextId(items: any[]): number {
  const max = items.reduce((m, it) => {
    const n = Number(it?.id);
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  return max + 1;
}

export function localDevEnabled() {
  return process.env.NODE_ENV !== "production" && process.env.LOCAL_DEV_STORE !== "0";
}

export function localDevicesList() {
  return readStore().devices;
}

export function localDevicesUpsert(payload: any) {
  const store = readStore();
  const now = new Date().toISOString();
  const idNum = payload?.id ? Number(payload.id) : null;
  if (idNum && Number.isFinite(idNum)) {
    store.devices = store.devices.map((d: any) => (Number(d.id) === idNum ? { ...d, ...payload, id: idNum, updated_at: now } : d));
  } else {
    const id = nextId(store.devices);
    store.devices.unshift({ ...payload, id, created_at: now, updated_at: now });
  }
  writeStore(store);
  return store.devices[0];
}

export function localDevicesDelete(id: number) {
  const store = readStore();
  store.devices = store.devices.filter((d: any) => Number(d.id) !== id);
  writeStore(store);
}

export function localFeaturesList() {
  return readStore().features;
}

export function localFeaturesUpsert(payload: any) {
  const store = readStore();
  const now = new Date().toISOString();
  const idNum = payload?.id ? Number(payload.id) : null;
  if (idNum && Number.isFinite(idNum)) {
    store.features = store.features.map((f: any) => (Number(f.id) === idNum ? { ...f, ...payload, id: idNum, updated_at: now } : f));
  } else {
    const id = nextId(store.features);
    store.features.unshift({ ...payload, id, created_at: now, updated_at: now });
  }
  writeStore(store);
  return store.features[0];
}

export function localFeaturesDelete(id: number) {
  const store = readStore();
  store.features = store.features.filter((f: any) => Number(f.id) !== id);
  writeStore(store);
}

export function localEwsNodesList() {
  return readStore().ewsNodes;
}

export function localEwsNodesUpsert(payload: any) {
  console.log(`[LocalStore] Upsert called with:`, payload);
  const store = readStore();
  console.log(`[LocalStore] Current nodes before upsert:`, store.ewsNodes.length);
  
  const now = new Date().toISOString();
  const id = String(payload?.id || "").trim();
  if (!id) {
    console.error(`[LocalStore] Empty ID, skipping upsert`);
    return null;
  }
  
  const next = { ...payload, id, updatedAt: now };
  const idx = store.ewsNodes.findIndex((n: any) => String(n?.id) === id);
  
  if (idx >= 0) {
    console.log(`[LocalStore] Updating existing node at index ${idx}`);
    store.ewsNodes[idx] = { ...store.ewsNodes[idx], ...next };
  } else {
    console.log(`[LocalStore] Creating new node`);
    store.ewsNodes.unshift(next);
  }
  
  writeStore(store);
  console.log(`[LocalStore] Saved! Total nodes: ${store.ewsNodes.length}`);
  
  return store.ewsNodes.find((n: any) => String(n?.id) === id) || null;
}
