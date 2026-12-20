"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Calendar,
  Database,
  Map as MapIcon,
  Mountain,
  TrendingUp,
} from "lucide-react";
import { fetchJsonSafe } from "@/lib/fetchJsonSafe";
import { DISASTER_YEARS } from "@/lib/constants";

/** Halaman ini butuh urutan kronologis (lama → baru) untuk grafik. */
const ARCHIVE_YEARS = [...DISASTER_YEARS].reverse();

const KECAMATAN_BANJARNEGARA = [
  "Banjarmangu",
  "Banjarnegara",
  "Batur",
  "Bawang",
  "Kalibening",
  "Karangkobar",
  "Madukara",
  "Mandiraja",
  "Pagedongan",
  "Pagentan",
  "Pandanarum",
  "Pejawaran",
  "Punggelan",
  "Purwanegara",
  "Purwareja Klampok",
  "Rakit",
  "Sigaluh",
  "Susukan",
  "Wanadadi",
  "Wanayasa",
];

const TYPE_COLORS: Record<string, string> = {
  "Tanah Longsor": "#a855f7",
  "Angin Kencang": "#06b6d4",
  Kebakaran: "#ef4444",
  Banjir: "#3b82f6",
  "Pohon Tumbang": "#10b981",
  "Rumah Roboh": "#f59e0b",
  "Gempa Bumi": "#8b5cf6",
  Kecelakaan: "#64748b",
  "Tidak Terklasifikasi": "#94a3b8",
  Karhutla: "#f97316",
  Petir: "#eab308",
  "Letusan Gunung Api": "#dc2626",
  "Orang Hilang": "#14b8a6",
  Kekeringan: "#d97706",
  "Cuaca Ekstrem": "#0ea5e9",
};

const FALLBACK_COLORS = [
  "#0f766e",
  "#be123c",
  "#4d7c0f",
  "#7c3aed",
  "#b45309",
  "#0369a1",
  "#a21caf",
  "#15803d",
];

type ArchiveFeature = {
  properties?: {
    event_type?: string | null;
    location?: string | null;
    event_date?: string | null;
    source_status?: string | null;
    source?: string | null;
  } | null;
};

type ArchiveCollection = { features?: ArchiveFeature[] } | null;

type DisasterRecord = {
  year: string;
  type: string;
  kecamatan: string | null;
};

type TypeStat = { name: string; value: number; color: string };

const KECAMATAN_ALIASES: Array<[RegExp, string]> = [
  [/purwareja\s+klampok|pwj\s+klampok|pasar\s+klampok/, "Purwareja Klampok"],
  [/punggeian/, "Punggelan"],
  [/banajarnegara/, "Banjarnegara"],
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseKecamatan(location?: string | null): string | null {
  if (!location) return null;
  const normalized = normalizeText(location);
  if (!normalized) return null;

  for (const [pattern, name] of KECAMATAN_ALIASES) {
    if (pattern.test(normalized)) return name;
  }

  const match = KECAMATAN_BANJARNEGARA.find((name) =>
    normalized.includes(normalizeText(name)),
  );
  return match ?? null;
}

function colorForType(name: string): string {
  if (TYPE_COLORS[name]) return TYPE_COLORS[name];
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) % FALLBACK_COLORS.length;
  }
  return FALLBACK_COLORS[hash];
}

export default function StatistikPage() {
  const [records, setRecords] = useState<DisasterRecord[]>([]);
  const [failedYears, setFailedYears] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadArchives() {
      const results = await Promise.all(
        ARCHIVE_YEARS.map(async (year) => {
          const data = await fetchJsonSafe<ArchiveCollection>(
            `/sungai/data/bencana-banjarnegara-${year}.normalized.geojson`,
            null,
          );
          const features = Array.isArray(data?.features) ? data.features : null;
          const yearRecords: DisasterRecord[] = (features ?? []).flatMap(
            (feature): DisasterRecord[] => {
              const props = feature?.properties;
              if (!props) return [];
              return [
                {
                  year,
                  type: props.event_type?.trim() || "Tidak Terklasifikasi",
                  kecamatan: parseKecamatan(props.location),
                },
              ];
            },
          );
          return { year, ok: features !== null, records: yearRecords };
        }),
      );

      if (cancelled) return;
      setRecords(results.flatMap((result) => result.records));
      setFailedYears(
        results.filter((result) => !result.ok).map((result) => result.year),
      );
      setLoading(false);
    }

    loadArchives();
    return () => {
      cancelled = true;
    };
  }, []);

  const typeStats = useMemo<TypeStat[]>(() => {
    const counts = new Map<string, number>();
    for (const record of records) {
      counts.set(record.type, (counts.get(record.type) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, value]) => ({ name, value, color: colorForType(name) }))
      .sort((a, b) => b.value - a.value);
  }, [records]);

  const topTypes = useMemo(
    () => typeStats.slice(0, 6).map((stat) => stat.name),
    [typeStats],
  );

  const yearSummaries = useMemo(() => {
    return ARCHIVE_YEARS.map((year) => {
      const yearRecords = records.filter((record) => record.year === year);
      const byType: Record<string, number> = {};
      for (const record of yearRecords) {
        byType[record.type] = (byType[record.type] ?? 0) + 1;
      }
      const dominant = Object.entries(byType).sort((a, b) => b[1] - a[1])[0];
      return {
        year,
        total: yearRecords.length,
        byType,
        dominant: dominant ? `${dominant[0]} (${dominant[1]})` : "–",
        distinctTypes: Object.keys(byType).length,
      };
    });
  }, [records]);

  const yearChartData = useMemo(() => {
    return yearSummaries.map((summary) => {
      const row: Record<string, string | number> = {
        tahun: summary.year,
        Total: summary.total,
      };
      for (const type of topTypes) {
        row[type] = summary.byType[type] ?? 0;
      }
      row["Lainnya"] =
        summary.total -
        topTypes.reduce((sum, type) => sum + (summary.byType[type] ?? 0), 0);
      return row;
    });
  }, [yearSummaries, topTypes]);

  const kecamatanStats = useMemo(() => {
    return KECAMATAN_BANJARNEGARA.map((name) => ({
      name,
      total: records.filter((record) => record.kecamatan === name).length,
    })).sort((a, b) => b.total - a.total);
  }, [records]);

  const parsedLocationCount = useMemo(
    () => records.filter((record) => record.kecamatan !== null).length,
    [records],
  );

  const pieData = useMemo(() => {
    const top = typeStats.slice(0, 6);
    const rest = typeStats.slice(6);
    const restTotal = rest.reduce((sum, stat) => sum + stat.value, 0);
    if (restTotal === 0) return top;
    return [
      ...top,
      {
        name: `Lainnya (${rest.length} jenis)`,
        value: restTotal,
        color: "#94a3b8",
      },
    ];
  }, [typeStats]);

  const mappedKecamatan = kecamatanStats.filter((stat) => stat.total > 0).length;
  const loadedYears = DISASTER_YEARS.length - failedYears.length;

  return (
    <div className="h-full w-full bg-slate-50 overflow-y-auto">
      <div className="bg-slate-900 border-b-4 border-teal-500 p-6 text-white">
        <div className="flex items-center gap-3 mb-2">
          <TrendingUp className="w-8 h-8" />
          <h1 className="text-2xl font-black uppercase tracking-tight">
            Statistik Bencana Banjarnegara
          </h1>
        </div>
        <p className="text-sm text-slate-300">
          Dihitung langsung dari arsip titik kejadian BPBD Banjarnegara
          2021–2025 (normalisasi) dan CEVADIS BPBD Jawa Tengah 2026 (status
          ACC).
        </p>
      </div>

      <div className="p-6 space-y-6 max-w-[1800px] mx-auto">
        {failedYears.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-800">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <p className="text-xs font-bold">
              Arsip tahun {failedYears.join(", ")} gagal dimuat. Angka di bawah
              hanya mencakup {loadedYears} tahun yang berhasil dibaca.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase">
                  Total Kejadian
                </p>
                <p className="text-2xl font-black text-slate-700">
                  {loading ? "…" : records.length.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-teal-100 rounded-lg flex items-center justify-center text-teal-600">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase">
                  Tahun Arsip
                </p>
                <p className="text-2xl font-black text-slate-700">
                  {loading ? "…" : loadedYears}
                </p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600">
                <Mountain className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase">
                  Jenis Bencana
                </p>
                <p className="text-2xl font-black text-slate-700">
                  {loading ? "…" : typeStats.length}
                </p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center text-amber-600">
                <MapIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase">
                  Kecamatan Terpetakan
                </p>
                <p className="text-2xl font-black text-slate-700">
                  {loading ? "…" : mappedKecamatan}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4" /> Kejadian per Tahun (jenis
              terbanyak)
            </h3>
            <ResponsiveContainer width="100%" height={320}>
              <AreaChart data={yearChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tahun" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis tick={{ fontSize: 11, fontWeight: 700 }} />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Legend wrapperStyle={{ fontSize: 10, fontWeight: 700 }} />
                {topTypes.map((type) => (
                  <Area
                    key={type}
                    type="monotone"
                    dataKey={type}
                    stackId="1"
                    stroke={colorForType(type)}
                    fill={colorForType(type)}
                    name={type}
                  />
                ))}
                <Area
                  type="monotone"
                  dataKey="Lainnya"
                  stackId="1"
                  stroke="#94a3b8"
                  fill="#94a3b8"
                  name="Lainnya"
                />
              </AreaChart>
            </ResponsiveContainer>
            <p className="text-[9px] text-slate-400 font-bold mt-2">
              Setiap titik kejadian dihitung satu kali berdasarkan tahun arsip.
            </p>
          </div>

          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2">
              <Mountain className="w-4 h-4" /> Distribusi Jenis
            </h3>
            <ResponsiveContainer width="100%" height={320}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  innerRadius={40}
                  dataKey="value"
                  nameKey="name"
                  label={({ name, percent }) =>
                    (percent ?? 0) >= 0.04
                      ? `${name} ${(((percent ?? 0) * 100)).toFixed(0)}%`
                      : ""
                  }
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
              </PieChart>
            </ResponsiveContainer>
            <p className="text-[9px] text-slate-400 font-bold">
              Enam jenis terbanyak ditampilkan terpisah, sisanya digabung.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
            <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2">
              <MapIcon className="w-4 h-4" /> Kejadian per Kecamatan
            </h3>
            <ResponsiveContainer width="100%" height={560}>
              <BarChart data={kecamatanStats} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fontWeight: 700 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 10, fontWeight: 700 }}
                  width={130}
                />
                <Tooltip contentStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="total" fill="#0f766e" name="Kejadian" radius={[0, 6, 6, 0]}>
                  <LabelList
                    dataKey="total"
                    position="right"
                    style={{ fontSize: 10, fontWeight: 700, fill: "#475569" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="text-[9px] text-slate-400 font-bold mt-2">
              Dari {records.length.toLocaleString("id-ID")} kejadian,{" "}
              {parsedLocationCount.toLocaleString("id-ID")} memiliki nama
              kecamatan yang terbaca di kolom lokasi.
            </p>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2">
                <Calendar className="w-4 h-4" /> Ringkasan per Tahun
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="p-3 text-left font-black text-slate-600">Tahun</th>
                      <th className="p-3 text-center font-black text-slate-600">Total</th>
                      <th className="p-3 text-left font-black text-slate-600">Jenis Dominan</th>
                      <th className="p-3 text-center font-black text-slate-600">Jenis Tercatat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearSummaries.map((summary, index) => (
                      <tr
                        key={summary.year}
                        className={`border-b ${index % 2 === 0 ? "bg-slate-50" : ""}`}
                      >
                        <td className="p-3 font-bold">{summary.year}</td>
                        <td className="p-3 text-center font-black text-slate-700">
                          {summary.total}
                        </td>
                        <td className="p-3 text-slate-600 font-bold">
                          {summary.dominant}
                        </td>
                        <td className="p-3 text-center text-slate-600 font-black">
                          {summary.distinctTypes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <h3 className="text-sm font-black text-slate-700 uppercase mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Jenis Bencana
              </h3>
              <div className="max-h-[330px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white">
                    <tr className="bg-slate-100">
                      <th className="p-2 text-left font-black text-slate-600">Jenis</th>
                      <th className="p-2 text-center font-black text-slate-600">Jumlah</th>
                      <th className="p-2 text-right font-black text-slate-600">Porsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {typeStats.map((stat) => (
                      <tr key={stat.name} className="border-b border-slate-100">
                        <td className="p-2 font-bold text-slate-700">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full mr-2"
                            style={{ backgroundColor: stat.color }}
                          />
                          {stat.name}
                        </td>
                        <td className="p-2 text-center font-black text-slate-700">
                          {stat.value}
                        </td>
                        <td className="p-2 text-right text-slate-500 font-bold">
                          {records.length > 0
                            ? ((stat.value / records.length) * 100).toFixed(1)
                            : "0.0"}
                          %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <h3 className="text-sm font-black text-amber-900 uppercase mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Catatan Data
          </h3>
          <ul className="space-y-2 text-[11px] text-amber-900 font-medium list-disc pl-5">
            <li>
              Angka dihitung dari berkas GeoJSON arsip di{" "}
              <code className="font-mono">public/data</code>, bukan dataset
              statis yang ditulis tangan.
            </li>
            <li>
              Kolom lokasi berupa teks bebas. Nama kecamatan hanya dipetakan
              bila tertulis eksplisit (termasuk variasi ejaan seperti
              &ldquo;Pwj Klampok&rdquo;):{" "}
              {parsedLocationCount.toLocaleString("id-ID")} dari{" "}
              {records.length.toLocaleString("id-ID")} kejadian berhasil
              dipetakan, sisanya tidak masuk grafik kecamatan.
            </li>
            <li>
              Arsip ternormalisasi tidak memuat jumlah korban maupun kerusakan
              rumah, sehingga metrik tersebut tidak ditampilkan. Untuk angka
              korban, rujuk sumber BPBD/CEVADIS resmi.
            </li>
            <li>
              Tanggal kejadian sebagian besar hanya berisi tahun, sehingga
              rincian bulanan tidak bisa dihitung.
            </li>
            <li>
              Kelengkapan arsip berbeda antar tahun (
              {yearSummaries.map((summary) => `${summary.year}: ${summary.total}`).join(", ")}).
              Jangan membaca penurunan tahunan sebagai tren bencana tanpa
              mempertimbangkan perbedaan kelengkapan ini.
            </li>
            <li>
              2026 bersumber dari CEVADIS BPBD Jawa Tengah dan hanya memuat
              kejadian berstatus ACC.
            </li>
          </ul>
        </div>

        <div className="text-center py-4">
          <p className="text-[9px] text-slate-400 font-bold">
            Sumber: arsip BPBD Banjarnegara 2021–2025 (ternormalisasi) &
            CEVADIS BPBD Jawa Tengah 2026 | Dihitung ulang setiap halaman
            dimuat
          </p>
        </div>
      </div>
    </div>
  );
}
