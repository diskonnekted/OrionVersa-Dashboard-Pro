import Link from "next/link";
import { Activity, BarChart3, BellRing, Building2, Globe, HeartHandshake, MousePointerClick, Shield, Smartphone, Users } from "lucide-react";

export default function InfoPage() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 z-50 sticky top-0">
        <div className="flex items-center gap-3">
          <img src="/sungai/logo.png" alt="Orion Logo" className="h-10 w-auto rounded object-contain" />
          <div className="flex flex-col leading-none">
            <span className="font-black text-slate-800 text-sm tracking-tight uppercase">Orion Intelligence</span>
            <span className="text-[8px] text-slate-400 font-bold tracking-[0.2em] uppercase mt-0.5">Banjarnegara Command Center</span>
          </div>
        </div>

        <nav className="flex gap-1 border-b border-slate-200" aria-label="Navigasi utama">
          <Link href="/" className="px-3 py-2 text-xs font-semibold text-slate-800 border-b-2 border-teal-700 flex items-center gap-2">
            <Activity className="w-3 h-3" /> Dashboard
          </Link>
          <Link href="/portal" target="_blank" className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-teal-800 border-b-2 border-transparent hover:border-teal-700 flex items-center gap-2">
            <Globe className="w-3 h-3" /> Portal
          </Link>
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        <section className="border-y border-slate-300 py-8 sm:py-10">
          <p className="text-xs font-semibold text-teal-800 mb-3">INFORMASI SISTEM</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-3">
            Mitigasi dan Pemantauan Banjarnegara
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-3xl leading-relaxed">
            Sistem integrasi mitigasi bencana dan pemantauan wilayah untuk mendukung respon cepat, transparansi data, dan koordinasi lintas pihak.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 mt-8 max-w-4xl">
            <Stat label="EWS" value="Realtime" tint="border-teal-700" />
            <Stat label="Pelaporan" value="Portal" tint="border-blue-700" />
            <Stat label="Peta" value="Interaktif" tint="border-emerald-700" />
            <Stat label="Komando" value="Terpadu" tint="border-amber-700" />
          </div>
        </section>

        <section className="mt-12 space-y-12">
          <AudienceSection
            icon={<Building2 className="w-6 h-6" />}
            tint="bg-blue-600"
            title="Pemerintah Kabupaten"
            subtitle="Optimalisasi tata kelola dan respon cepat"
            cards={[
              {
                icon: <BarChart3 className="w-6 h-6 text-blue-600" />,
                title: "Pengambilan Keputusan Berbasis Data",
                desc: "Akses data real-time kondisi lapangan untuk kebijakan yang akurat dan terukur.",
                color: "bg-blue-50 border-blue-100",
              },
              {
                icon: <BellRing className="w-6 h-6 text-blue-600" />,
                title: "Respon Bencana Terpadu",
                desc: "Sistem peringatan dini (EWS) mempercepat mobilisasi bantuan ke titik kritis.",
                color: "bg-blue-50 border-blue-100",
              },
              {
                icon: <Activity className="w-6 h-6 text-blue-600" />,
                title: "Pemantauan Infrastruktur",
                desc: "Monitoring aset daerah seperti jembatan, jalan, dan sungai secara digital 24/7.",
                color: "bg-blue-50 border-blue-100",
              },
            ]}
          />

          <AudienceSection
            icon={<Users className="w-6 h-6" />}
            tint="bg-emerald-600"
            title="Warga Masyarakat"
            subtitle="Rasa aman dan kemudahan akses informasi"
            cards={[
              {
                icon: <Shield className="w-6 h-6 text-emerald-600" />,
                title: "Peringatan Dini (EWS)",
                desc: "Notifikasi instan saat level air sungai naik atau terdeteksi pergerakan tanah.",
                color: "bg-emerald-50 border-emerald-100",
              },
              {
                icon: <Smartphone className="w-6 h-6 text-emerald-600" />,
                title: "Pelaporan Mudah",
                desc: "Laporkan kejadian bencana atau kerusakan fasilitas langsung dari HP via Portal.",
                color: "bg-emerald-50 border-emerald-100",
              },
              {
                icon: <HeartHandshake className="w-6 h-6 text-emerald-600" />,
                title: "Edukasi & Mitigasi",
                desc: "Peta rawan bencana membantu warga lebih waspada dan siap siaga.",
                color: "bg-emerald-50 border-emerald-100",
              },
            ]}
          />

          <AudienceSection
            icon={<Globe className="w-6 h-6" />}
            tint="bg-amber-500"
            title="Penduduk Luar / Wisatawan"
            subtitle="Informasi akurat untuk mobilitas aman"
            cards={[
              {
                icon: <Activity className="w-6 h-6 text-amber-600" />,
                title: "Informasi Jalur Aman",
                desc: "Ketahui kondisi jalan dan cuaca terkini sebelum melintasi wilayah Banjarnegara.",
                color: "bg-amber-50 border-amber-100",
              },
              {
                icon: <MousePointerClick className="w-6 h-6 text-amber-600" />,
                title: "Potensi Investasi",
                desc: "Data tata guna lahan dan infrastruktur yang transparan menarik minat investor.",
                color: "bg-amber-50 border-amber-100",
              },
              {
                icon: <Building2 className="w-6 h-6 text-amber-600" />,
                title: "Referensi Riset",
                desc: "Sumber data valid bagi akademisi dan peneliti studi kebencanaan.",
                color: "bg-amber-50 border-amber-100",
              },
            ]}
          />
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/sungai/logo.png" alt="Logo BPBD" className="h-10 w-auto object-contain" />
            <div>
              <p className="font-black text-slate-800 uppercase">Orion Intelligence</p>
              <p className="text-xs text-slate-500">Banjarnegara Command Center</p>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest text-center md:text-right">
            © {new Date().getFullYear()} Pemerintah Kabupaten Banjarnegara
          </p>
        </div>
      </footer>
    </div>
  );
}

function Stat({ label, value, tint }: { label: string; value: string; tint: string }) {
  return (
    <div className={`border-l-2 pl-3 py-1 ${tint}`}>
      <p className="text-[10px] font-semibold uppercase text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-slate-900 mt-1">{value}</p>
    </div>
  );
}

function AudienceSection({
  icon,
  tint,
  title,
  subtitle,
  cards,
}: {
  icon: React.ReactNode;
  tint: string;
  title: string;
  subtitle: string;
  cards: Array<{ icon: React.ReactNode; title: string; desc: string; color: string }>;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 border-b border-slate-300 pb-3">
        <div className={`w-9 h-9 shrink-0 ${tint} flex items-center justify-center text-white rounded`}>
          {icon}
        </div>
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900">{title}</h2>
          <p className="text-slate-500 text-sm">{subtitle}</p>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-x-6 gap-y-0">
        {cards.map((c) => (
          <Card key={c.title} icon={c.icon} title={c.title} desc={c.desc} color={c.color} />
        ))}
      </div>
    </div>
  );
}

function Card({ icon, title, desc, color }: { icon: React.ReactNode; title: string; desc: string; color: string }) {
  return (
    <div className={`py-5 border-b ${color} hover:bg-slate-50 transition-colors`}>
      <div className="mb-3 text-slate-700 w-8 h-8 flex items-center justify-center border border-slate-200 rounded">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-slate-900 mb-2 leading-snug">{title}</h3>
      <p className="text-[11px] text-slate-600 leading-relaxed">{desc}</p>
    </div>
  );
}
