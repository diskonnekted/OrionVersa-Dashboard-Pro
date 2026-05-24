"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { BellRing, Wifi, Database, Globe, Moon, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";

async function fetchJsonSafe<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: {
        pragma: "no-cache",
        "cache-control": "no-cache",
      },
    });
    if (!res.ok) return fallback;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("json")) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

// Lazy load komponen dashboard agar initial load cepat
const DashboardExplorer = dynamic(() => import("./DashboardExplorer"), { ssr: false });
const DashboardAnalysis = dynamic(() => import("./DashboardAnalysis"), { ssr: false });
const DashboardMonitor = dynamic(() => import("./DashboardMonitor"), { ssr: false });
const DashboardReports = dynamic(() => import("./DashboardReports"), { ssr: false });
const DashboardAdmin = dynamic(() => import("./DashboardAdmin"), { ssr: false });
const StatistikPage = dynamic(() => import("@/app/statistik/page"), { ssr: false });
const DisasterManagement = dynamic(() => import("./DisasterManagement"), { ssr: false });

export default function MapComponent() {
  const [activeTab, setActiveTab] = useState("explorer");
  const [ewsAlert, setEwsAlert] = useState(false);
  const [reportAlert, setReportAlert] = useState(false);
  const [mapTheme, setMapTheme] = useState<"light" | "dark">("light");
  const router = useRouter();

  useEffect(() => {
    // 0. Auth Protection
    const user = localStorage.getItem("orion_user");
    if (!user) {
      router.push("/login");
      return;
    }

    const checkAlerts = async () => {
      try {
        // 1. Check EWS Danger Signals
        const ewsData = await fetchJsonSafe<any[]>("/sungai/api/ews/push?summary=1", []);
        const hasDanger = ewsData.some((d: any) => d.type === 'flood' ? d.lastValue > 200 : d.lastValue > 15);
        setEwsAlert(hasDanger);

        // 2. Check Unvalidated Reports
        const reports = await fetchJsonSafe<any[]>("/sungai/api/reports/summary", []);
        const hasNewReport = reports.some((r: any) => !r.isValidated);
        setReportAlert(hasNewReport);
      } catch (e) {}
    };

    checkAlerts();
    const baseFast = process.env.NODE_ENV === "development" ? 5000 : 10000;
    const baseSlow = process.env.NODE_ENV === "development" ? 15000 : 60000;
    const intervalMs = (ewsAlert || reportAlert) ? baseFast : baseSlow;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      checkAlerts();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [router, ewsAlert, reportAlert]);

  useEffect(() => {
    const saved = localStorage.getItem("orion_map_theme");
    if (saved === "light" || saved === "dark") setMapTheme(saved);
  }, []);

  useEffect(() => {
    localStorage.setItem("orion_map_theme", mapTheme);
  }, [mapTheme]);

  return (
    <div className="h-screen w-screen flex flex-col bg-white overflow-hidden font-sans">
      {/* GLOBAL NAVIGATION HEADER */}
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 z-50 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <img src="/sungai/logo.png" alt="Orion Logo" className="h-10 w-auto rounded object-contain" />
          <div className="flex flex-col leading-none">
            <span className="font-black text-slate-800 text-sm tracking-tight uppercase">Orion Intelligence</span>
            <span className="text-[8px] text-slate-400 font-bold tracking-[0.2em] uppercase mt-0.5">Banjarnegara Command Center</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border-2 transition-all duration-500 ${ewsAlert ? 'bg-red-50 border-red-500 animate-pulse' : 'bg-slate-50 border-slate-100 opacity-40'}`}>
            <Wifi className={`w-4 h-4 ${ewsAlert ? 'text-red-600' : 'text-slate-400'}`} />
            <span className={`text-[9px] font-black uppercase ${ewsAlert ? 'text-red-700' : 'text-slate-500'}`}>
              {ewsAlert ? 'EWS DANGER' : 'EWS SAFE'}
            </span>
          </div>

          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border-2 transition-all duration-500 ${reportAlert ? 'bg-amber-50 border-amber-500 shadow-sm' : 'bg-slate-50 border-slate-100 opacity-40'}`}>
            <BellRing className={`w-4 h-4 ${reportAlert ? 'text-amber-600' : 'text-slate-400'}`} />
            <span className={`text-[9px] font-black uppercase ${reportAlert ? 'text-amber-700' : 'text-slate-500'}`}>
              {reportAlert ? 'NEW REPORTS' : 'NO REPORTS'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMapTheme((t) => (t === "dark" ? "light" : "dark"))}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border-2 bg-slate-50 border-slate-100 hover:border-slate-200 transition-all"
            title={mapTheme === "dark" ? "Mode terang" : "Mode gelap"}
          >
            {mapTheme === "dark" ? (
              <Moon className="w-4 h-4 text-slate-700" />
            ) : (
              <Sun className="w-4 h-4 text-amber-600" />
            )}
            <span className="text-[9px] font-black uppercase text-slate-600">{mapTheme}</span>
          </button>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-2xl gap-1 border border-slate-200">
          {[
            { id: "explorer", label: "Explorer", color: "text-indigo-600" },
            { id: "analysis", label: "Analysis", color: "text-red-600" },
            { id: "monitor", label: "Monitor EWS", color: "text-green-600" },
            { id: "reports", label: "Reporting", color: "text-blue-600" },
            { id: "log", label: "Log Bencana", color: "text-amber-600" },
            { id: "admin", label: "Admin", color: "text-slate-800" },
            { id: "statistik", label: "Statistik", color: "text-emerald-600" }
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all duration-300 ${activeTab === tab.id ? "bg-white shadow-lg text-slate-800" : "text-slate-400 hover:text-slate-600"}`}>
              {tab.label}
            </button>
          ))}
          <Link href="/portal" target="_blank" className="px-4 py-2 rounded-xl text-[10px] font-black uppercase text-indigo-600 bg-indigo-50 hover:bg-indigo-100 flex items-center gap-1 transition-all">
            <Globe className="w-3 h-3" /> Portal
          </Link>
          <Link href="/info" target="_blank" className="px-4 py-2 rounded-xl text-[10px] font-black uppercase text-slate-500 hover:bg-slate-100 flex items-center gap-1 transition-all">
            <Database className="w-3 h-3" /> Info
          </Link>
        </div>
      </header>

      {/* INDEPENDENT WORKSPACES */}
      <div className="flex-1 relative h-full w-full overflow-hidden">
        {activeTab === "explorer" && <DashboardExplorer mapTheme={mapTheme} />}
        {activeTab === "analysis" && <DashboardAnalysis mapTheme={mapTheme} />}
        {activeTab === "monitor" && <DashboardMonitor mapTheme={mapTheme} />}
        {activeTab === "reports" && <DashboardReports mapTheme={mapTheme} />}
        {activeTab === "log" && <DisasterManagement />}
        {activeTab === "admin" && <DashboardAdmin mapTheme={mapTheme} />}
        {activeTab === "statistik" && <StatistikPage />}
      </div>
    </div>
  );
}
