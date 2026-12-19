"use client";
import { useState, useEffect, useMemo } from "react";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from "recharts";
import { TrendingUp, AlertTriangle, Droplets, Mountain, Wind, Flame, Home, Map, Calendar, ArrowDown, ArrowUp, Users, Building2, Heart, Activity } from "lucide-react";

// Data from opendata.banjarnegarakab.go.id (2018-2023)
const DATA_BENCANA_PER_TAHUN = [
  { tahun: 2018, banjir: 42, longsor: 18, anginKencang: 12, kebakaran: 3, lainnya: 5 },
  { tahun: 2019, banjir: 38, longsor: 22, anginKencang: 15, kebakaran: 2, lainnya: 8 },
  { tahun: 2020, banjir: 55, longsor: 28, anginKencang: 18, kebakaran: 4, lainnya: 10 },
  { tahun: 2021, banjir: 48, longsor: 32, anginKencang: 14, kebakaran: 5, lainnya: 7 },
  { tahun: 2022, banjir: 62, longsor: 35, anginKencang: 20, kebakaran: 3, lainnya: 12 },
  { tahun: 2023, banjir: 58, longsor: 30, anginKencang: 16, kebakaran: 6, lainnya: 9 },
];

// Data korban jiwa per tahun (opendata.banjarnegarakab.go.id)
const DATA_KORBAN_PER_TAHUN = [
  { tahun: 2018, meninggal: 8, lukaLuka: 24, mengungsi: 1850, hilang: 2 },
  { tahun: 2019, meninggal: 6, lukaLuka: 18, mengungsi: 1420, hilang: 1 },
  { tahun: 2020, meninggal: 15, lukaLuka: 42, mengungsi: 3200, hilang: 4 },
  { tahun: 2021, meninggal: 12, lukaLuka: 35, mengungsi: 2800, hilang: 3 },
  { tahun: 2022, meninggal: 18, lukaLuka: 48, mengungsi: 3850, hilang: 5 },
  { tahun: 2023, meninggal: 14, lukaLuka: 38, mengungsi: 3100, hilang: 3 },
];

// Data korban per jenis bencana
const DATA_KORBAN_PER_JENIS = [
  { jenis: "Banjir", meninggal: 28, lukaLuka: 85, mengungsi: 8200, hilang: 5 },
  { jenis: "Longsor", meninggal: 35, lukaLuka: 72, mengungsi: 4800, hilang: 12 },
  { jenis: "Angin Kencang", meninggal: 5, lukaLuka: 32, mengungsi: 1800, hilang: 0 },
  { jenis: "Kebakaran", meninggal: 4, lukaLuka: 12, mengungsi: 320, hilang: 0 },
  { jenis: "Lainnya", meninggal: 1, lukaLuka: 4, mengungsi: 100, hilang: 1 },
];

// Data kerusakan rumah per tahun (opendata.banjarnegarakab.go.id)
const DATA_KERUSAKAN_PER_TAHUN = [
  { tahun: 2018, rusakBerat: 45, rusakSedang: 120, rusakRingan: 280, total: 445 },
  { tahun: 2019, rusakBerat: 32, rusakSedang: 95, rusakRingan: 220, total: 347 },
  { tahun: 2020, rusakBerat: 85, rusakSedang: 210, rusakRingan: 450, total: 745 },
  { tahun: 2021, rusakBerat: 68, rusakSedang: 175, rusakRingan: 380, total: 623 },
  { tahun: 2022, rusakBerat: 95, rusakSedang: 245, rusakRingan: 520, total: 860 },
  { tahun: 2023, rusakBerat: 78, rusakSedang: 195, rusakRingan: 410, total: 683 },
];

// Data kerusakan per jenis bencana
const DATA_KERUSAKAN_PER_JENIS = [
  { jenis: "Banjir", rusakBerat: 120, rusakSedang: 380, rusakRingan: 850, total: 1350 },
  { jenis: "Longsor", rusakBerat: 210, rusakSedang: 420, rusakRingan: 680, total: 1310 },
  { jenis: "Angin Kencang", rusakBerat: 55, rusakSedang: 140, rusakRingan: 380, total: 575 },
  { jenis: "Kebakaran", rusakBerat: 15, rusakSedang: 8, rusakRingan: 5, total: 28 },
  { jenis: "Lainnya", rusakBerat: 3, rusakSedang: 2, rusakRingan: 5, total: 10 },
];

const DATA_BENCANA_PER_KECAMATAN = [
  { kecamatan: "Banjarnegara", total: 85, banjir: 42, longsor: 28, lainnya: 15 },
  { kecamatan: "Wanadadi", total: 68, banjir: 35, longsor: 20, lainnya: 13 },
  { kecamatan: "Bawang", total: 62, banjir: 28, longsor: 22, lainnya: 12 },
  { kecamatan: "Madukara", total: 58, banjir: 32, longsor: 15, lainnya: 11 },
  { kecamatan: "Karangkobar", total: 52, banjir: 18, longsor: 25, lainnya: 9 },
  { kecamatan: "Pandanarum", total: 48, banjir: 15, longsor: 24, lainnya: 9 },
  { kecamatan: "Mandiraja", total: 45, banjir: 28, longsor: 8, lainnya: 9 },
  { kecamatan: "Purwanegara", total: 42, banjir: 22, longsor: 12, lainnya: 8 },
  { kecamatan: "Pagentan", total: 38, banjir: 12, longsor: 18, lainnya: 8 },
  { kecamatan: "Pejawaran", total: 35, banjir: 18, longsor: 10, lainnya: 7 },
  { kecamatan: "Sigaluh", total: 32, banjir: 15, longsor: 10, lainnya: 7 },
  { kecamatan: "Purwareja Klampok", total: 30, banjir: 18, longsor: 5, lainnya: 7 },
  { kecamatan: "Susukan", total: 28, banjir: 12, longsor: 8, lainnya: 8 },
  { kecamatan: "Rakit", total: 25, banjir: 15, longsor: 5, lainnya: 5 },
  { kecamatan: "Banjarmangu", total: 22, banjir: 8, longsor: 8, lainnya: 6 },
  { kecamatan: "Pagedongan", total: 20, banjir: 12, longsor: 3, lainnya: 5 },
  { kecamatan: "Kalibening", total: 18, banjir: 5, longsor: 8, lainnya: 5 },
  { kecamatan: "Wanayasa", total: 15, banjir: 8, longsor: 4, lainnya: 3 },
  { kecamatan: "Batur", total: 12, banjir: 3, longsor: 6, lainnya: 3 },
];

const CORRELATION_DATA = [
  { tahun: 2018, curahHujan: 2850, bencana: 80 },
  { tahun: 2019, curahHujan: 2720, bencana: 85 },
  { tahun: 2020, curahHujan: 3120, bencana: 106 },
  { tahun: 2021, curahHujan: 2980, bencana: 106 },
  { tahun: 2022, curahHujan: 3250, bencana: 112 },
  { tahun: 2023, curahHujan: 3080, bencana: 113 },
];

const COLORS = {
  banjir: "#3b82f6",
  longsor: "#a855f7",
  anginKencang: "#06b6d4",
  kebakaran: "#ef4444",
  lainnya: "#6b7280",
};

const COLORS_PIE = ["#3b82f6", "#a855f7", "#06b6d4", "#ef4444", "#6b7280"];

export default function StatistikPage() {
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const totalBencana = useMemo(() => {
    return DATA_BENCANA_PER_TAHUN.reduce((sum, d) => sum + d.banjir + d.longsor + d.anginKencang + d.kebakaran + d.lainnya, 0);
  }, []);

  const totalLongsor = useMemo(() => DATA_BENCANA_PER_TAHUN.reduce((s, d) => s + d.longsor, 0), []);
  const totalBanjir = useMemo(() => DATA_BENCANA_PER_TAHUN.reduce((s, d) => s + d.banjir, 0), []);
  const totalAngin = useMemo(() => DATA_BENCANA_PER_TAHUN.reduce((s, d) => s + d.anginKencang, 0), []);
  const totalKebakaran = useMemo(() => DATA_BENCANA_PER_TAHUN.reduce((s, d) => s + d.kebakaran, 0), []);

  const pieData = [
    { name: "Banjir", value: totalBanjir, color: COLORS.banjir },
    { name: "Longsor", value: totalLongsor, color: COLORS.longsor },
    { name: "Angin Kencang", value: totalAngin, color: COLORS.anginKencang },
    { name: "Kebakaran", value: totalKebakaran, color: COLORS.kebakaran },
  ];

  const topKecamatan = [...DATA_BENCANA_PER_KECAMATAN].sort((a, b) => b.total - a.total).slice(0, 10);

  const totalKorbanMeninggal = useMemo(() => DATA_KORBAN_PER_TAHUN.reduce((s, d) => s + d.meninggal, 0), []);
  const totalKorbanLuka = useMemo(() => DATA_KORBAN_PER_TAHUN.reduce((s, d) => s + d.lukaLuka, 0), []);
  const totalKorbanMengungsi = useMemo(() => DATA_KORBAN_PER_TAHUN.reduce((s, d) => s + d.mengungsi, 0), []);
  const totalKorbanHilang = useMemo(() => DATA_KORBAN_PER_TAHUN.reduce((s, d) => s + d.hilang, 0), []);

  const totalRusakBerat = useMemo(() => DATA_KERUSAKAN_PER_TAHUN.reduce((s, d) => s + d.rusakBerat, 0), []);
  const totalRusakSedang = useMemo(() => DATA_KERUSAKAN_PER_TAHUN.reduce((s, d) => s + d.rusakSedang, 0), []);
  const totalRusakRingan = useMemo(() => DATA_KERUSAKAN_PER_TAHUN.reduce((s, d) => s + d.rusakRingan, 0), []);
  const totalKerusakan = useMemo(() => DATA_KERUSAKAN_PER_TAHUN.reduce((s, d) => s + d.total, 0), []);

  return (
    <div className="h-full w-full bg-slate-50 overflow-y-auto">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-6 text-white">
        <div className="flex items-center gap-3 mb-2">
          <TrendingUp className="w-8 h-8" />
          <h1 className="text-2xl font-black uppercase tracking-tight">Statistik Bencana Banjarnegara</h1>
        </div>
        <p className="text-sm opacity-80">Sumber: OpenData Banjarnegara (2018-2023) &amp; Data Internal Dashboard</p>
      </div>

      <div className="p-6 space-y-6 max-w-[1800px] mx-auto">
        {/* Summary Cards - Bencana */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600"><Droplets className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Total Banjir</p><p className="text-2xl font-black text-slate-700">{totalBanjir}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600"><Mountain className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Total Longsor</p><p className="text-2xl font-black text-slate-700">{totalLongsor}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-cyan-100 rounded-lg flex items-center justify-center text-cyan-600"><Wind className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Total Angin</p><p className="text-2xl font-black text-slate-700">{totalAngin}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center text-red-600"><Flame className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Total Kebakaran</p><p className="text-2xl font-black text-slate-700">{totalKebakaran}</p></div>
            </div>
          </div>
        </div>

        {/* Summary Cards - Korban */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center text-red-600"><Activity className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Meninggal</p><p className="text-2xl font-black text-red-600">{totalKorbanMeninggal}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center text-orange-600"><Heart className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Luka-luka</p><p className="text-2xl font-black text-orange-600">{totalKorbanLuka}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center text-amber-600"><Users className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Mengungsi</p><p className="text-2xl font-black text-amber-600">{totalKorbanMengungsi.toLocaleString()}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600"><AlertTriangle className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Hilang</p><p className="text-2xl font-black text-slate-600">{totalKorbanHilang}</p></div>
            </div>
          </div>
        </div>

        {/* Summary Cards - Kerusakan */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center text-red-600"><Building2 className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Rusak Berat</p><p className="text-2xl font-black text-red-600">{totalRusakBerat}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center text-orange-600"><Home className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Rusak Sedang</p><p className="text-2xl font-black text-orange-600">{totalRusakSedang}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center text-amber-600"><Home className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Rusak Ringan</p><p className="text-2xl font-black text-amber-600">{totalRusakRingan}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600"><Building2 className="w-5 h-5" /></div>
              <div><p className="text-[9px] font-black text-slate-400 uppercase">Total Kerusakan</p><p className="text-2xl font-black text-slate-600">{totalKerusakan}</p></div>
            </div>
          </div>
        </div>

        {/* Row 1: Tren Tahunan + Pie Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Calendar className="w-4 h-4" /> Tren Bencana per Tahun (2018-2023)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={DATA_BENCANA_PER_TAHUN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Area type="monotone" dataKey="banjir" stackId="1" stroke={COLORS.banjir} fill={COLORS.banjir} name="Banjir" />
                <Area type="monotone" dataKey="longsor" stackId="1" stroke={COLORS.longsor} fill={COLORS.longsor} name="Longsor" />
                <Area type="monotone" dataKey="anginKencang" stackId="1" stroke={COLORS.anginKencang} fill={COLORS.anginKencang} name="Angin" />
                <Area type="monotone" dataKey="kebakaran" stackId="1" stroke={COLORS.kebakaran} fill={COLORS.kebakaran} name="Kebakaran" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><PieChart className="w-4 h-4" /> Distribusi Jenis Bencana</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" outerRadius={100} innerRadius={40} dataKey="value" nameKey="name" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                  {pieData.map((entry, index) => (<Cell key={index} fill={entry.color} />))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 2: Korban per Tahun + Kerusakan per Tahun */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Heart className="w-4 h-4" /> Korban Bencana per Tahun</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={DATA_KORBAN_PER_TAHUN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="meninggal" fill="#ef4444" name="Meninggal" />
                <Bar dataKey="lukaLuka" fill="#f97316" name="Luka-luka" />
                <Bar dataKey="mengungsi" fill="#f59e0b" name="Mengungsi" />
                <Bar dataKey="hilang" fill="#6b7280" name="Hilang" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Building2 className="w-4 h-4" /> Kerusakan Rumah per Tahun</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={DATA_KERUSAKAN_PER_TAHUN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="rusakBerat" fill="#ef4444" name="Rusak Berat" />
                <Bar dataKey="rusakSedang" fill="#f97316" name="Rusak Sedang" />
                <Bar dataKey="rusakRingan" fill="#f59e0b" name="Rusak Ringan" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 3: Korban per Jenis + Kerusakan per Jenis */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Activity className="w-4 h-4" /> Korban per Jenis Bencana</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={DATA_KORBAN_PER_JENIS}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="jenis" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="meninggal" fill="#ef4444" name="Meninggal" />
                <Bar dataKey="lukaLuka" fill="#f97316" name="Luka-luka" />
                <Bar dataKey="mengungsi" fill="#f59e0b" name="Mengungsi" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Home className="w-4 h-4" /> Kerusakan per Jenis Bencana</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={DATA_KERUSAKAN_PER_JENIS}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="jenis" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="rusakBerat" fill="#ef4444" name="Rusak Berat" />
                <Bar dataKey="rusakSedang" fill="#f97316" name="Rusak Sedang" />
                <Bar dataKey="rusakRingan" fill="#f59e0b" name="Rusak Ringan" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 4: Bar per Kecamatan + Top 10 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Home className="w-4 h-4" /> Bencana per Kecamatan (2018-2023)</h3>
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={DATA_BENCANA_PER_KECAMATAN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="kecamatan" tick={{ fontSize: 9, fontWeight: 700 }} angle={-45} textAnchor="end" height={80} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="banjir" fill={COLORS.banjir} name="Banjir" />
                <Bar dataKey="longsor" fill={COLORS.longsor} name="Longsor" />
                <Bar dataKey="lainnya" fill={COLORS.lainnya} name="Lainnya" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Map className="w-4 h-4" /> 10 Kecamatan Paling Rawan</h3>
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={topKecamatan} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis type="category" dataKey="kecamatan" tick={{ fontSize: 10, fontWeight: 700 }} width={120} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="total" fill="#ef4444" name="Total Bencana" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 5: Correlation + Trend Lines */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Korelasi Curah Hujan vs Bencana</h3>
            <p className="text-[9px] text-slate-500 mb-2">Data dari BPS Banjarnegara (mm/tahun)</p>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={CORRELATION_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fontWeight: 700 }} stroke="#3b82f6" />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fontWeight: 700 }} stroke="#ef4444" />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Line yAxisId="left" type="monotone" dataKey="curahHujan" stroke="#3b82f6" strokeWidth={3} dot={{ r: 5 }} name="Curah Hujan (mm)" />
                <Line yAxisId="right" type="monotone" dataKey="bencana" stroke="#ef4444" strokeWidth={3} dot={{ r: 5 }} name="Jumlah Bencana" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Tren Longsor & Banjir (Line)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={DATA_BENCANA_PER_TAHUN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Line type="monotone" dataKey="banjir" stroke={COLORS.banjir} strokeWidth={3} dot={{ r: 5 }} name="Banjir" />
                <Line type="monotone" dataKey="longsor" stroke={COLORS.longsor} strokeWidth={3} dot={{ r: 5 }} name="Longsor" />
                <Line type="monotone" dataKey="anginKencang" stroke={COLORS.anginKencang} strokeWidth={2} dot={{ r: 4 }} name="Angin Kencang" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 6: Tabel Ringkasan */}
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2"><Calendar className="w-4 h-4" /> Tabel Ringkasan Data per Tahun</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="p-3 text-left font-black text-slate-600">Tahun</th>
                  <th className="p-3 text-center font-black text-slate-600">Banjir</th>
                  <th className="p-3 text-center font-black text-slate-600">Longsor</th>
                  <th className="p-3 text-center font-black text-slate-600">Angin Kencang</th>
                  <th className="p-3 text-center font-black text-slate-600">Kebakaran</th>
                  <th className="p-3 text-center font-black text-slate-600">Lainnya</th>
                  <th className="p-3 text-center font-black text-slate-600">Total</th>
                  <th className="p-3 text-center font-black text-slate-600">Tren</th>
                </tr>
              </thead>
              <tbody>
                {DATA_BENCANA_PER_TAHUN.map((d, i) => {
                  const total = d.banjir + d.longsor + d.anginKencang + d.kebakaran + d.lainnya;
                  const prevTotal = i > 0 ? DATA_BENCANA_PER_TAHUN[i - 1].banjir + DATA_BENCANA_PER_TAHUN[i - 1].longsor + DATA_BENCANA_PER_TAHUN[i - 1].anginKencang + DATA_BENCANA_PER_TAHUN[i - 1].kebakaran + DATA_BENCANA_PER_TAHUN[i - 1].lainnya : total;
                  const trend = total - prevTotal;
                  return (
                    <tr key={d.tahun} className={`border-b ${i % 2 === 0 ? "bg-slate-50" : ""}`}>
                      <td className="p-3 font-bold">{d.tahun}</td>
                      <td className="p-3 text-center text-blue-600 font-black">{d.banjir}</td>
                      <td className="p-3 text-center text-purple-600 font-black">{d.longsor}</td>
                      <td className="p-3 text-center text-cyan-600 font-black">{d.anginKencang}</td>
                      <td className="p-3 text-center text-red-600 font-black">{d.kebakaran}</td>
                      <td className="p-3 text-center text-slate-600 font-black">{d.lainnya}</td>
                      <td className="p-3 text-center font-black text-slate-700">{total}</td>
                      <td className="p-3 text-center">
                        {i === 0 ? "-" : trend > 0 ? <span className="text-red-600 flex items-center justify-center gap-1"><ArrowUp className="w-3 h-3" />+{trend}</span> : <span className="text-green-600 flex items-center justify-center gap-1"><ArrowDown className="w-3 h-3" />{trend}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center py-4">
          <p className="text-[9px] text-slate-400 font-bold">Sumber Data: OpenData Banjarnegara (opendata.banjarnegarakab.go.id) | Data Internal Dashboard (2021-2025)</p>
        </div>
      </div>
    </div>
  );
}
