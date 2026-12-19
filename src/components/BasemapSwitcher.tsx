"use client";

import { BASEMAP_CATALOG } from "@/lib/basemap";

export default function BasemapSwitcher({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const active = BASEMAP_CATALOG.find((basemap) => basemap.id === value);
  const groups = Array.from(new Set(BASEMAP_CATALOG.map((basemap) => basemap.group)));

  return (
    <div className="space-y-2">
      <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1 border-l-2 border-indigo-200">
        Basemap
      </h4>
      <div className="flex flex-col gap-1">
        <label
          className={`flex items-center gap-2.5 p-2 rounded-lg cursor-pointer transition-all hover:bg-slate-50 ${
            !value ? "bg-indigo-50/60 shadow-sm border border-indigo-100" : "border border-transparent"
          }`}
          title="Otomatis pindah penyedia jika tile gagal dimuat"
        >
          <input
            type="radio"
            name="basemap"
            checked={!value}
            onChange={() => onChange("")}
            className="w-3.5 h-3.5 text-indigo-600 border-slate-300"
          />
          <span className={`text-[11px] font-bold ${!value ? "text-indigo-800" : "text-slate-600"}`}>
            Otomatis (Fallback)
          </span>
        </label>

        {groups.map((group) => (
          <div key={group} className="pl-2">
            <span className="block text-[8px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
              {group}
            </span>
            <div className="flex flex-col gap-1">
              {BASEMAP_CATALOG.filter((basemap) => basemap.group === group).map((basemap) => (
                <label
                  key={basemap.id}
                  className={`flex items-center gap-2.5 p-1.5 rounded-lg cursor-pointer transition-all hover:bg-slate-50 ${
                    value === basemap.id
                      ? "bg-indigo-50/60 shadow-sm border border-indigo-100"
                      : "border border-transparent"
                  }`}
                  title={basemap.attribution.replace(/<[^>]*>/g, "")}
                >
                  <input
                    type="radio"
                    name="basemap"
                    checked={value === basemap.id}
                    onChange={() => onChange(basemap.id)}
                    className="w-3.5 h-3.5 text-indigo-600 border-slate-300"
                  />
                  <span
                    className={`text-[11px] font-bold ${
                      value === basemap.id ? "text-indigo-800" : "text-slate-600"
                    }`}
                  >
                    {basemap.name}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}

        {active && (
          <p className="text-[8px] text-slate-400 leading-tight pt-1 pl-1">
            Aktif: {active.name} - {active.attribution.replace(/<[^>]*>/g, "")}
          </p>
        )}
      </div>
    </div>
  );
}
