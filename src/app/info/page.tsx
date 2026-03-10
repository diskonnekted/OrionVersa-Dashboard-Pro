import Link from "next/link";
import { 
  Shield, Users, Globe, ArrowRight, Activity, 
  BarChart3, HeartHandshake, Building2, Map, BellRing,
  Smartphone, MousePointerClick
} from "lucide-react";

export default function InfoPage() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      {/* HERO SECTION */}
      <div className="relative bg-indigo-900 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-20">
            <div className="absolute top-0 -left-4 w-72 h-72 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob"></div>
            <div className="absolute top-0 -right-4 w-72 h-72 bg-yellow-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-2000"></div>
            <div className="absolute -bottom-8 left-20 w-72 h-72 bg-pink-500 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-4000"></div>
        </div>
        
        <div className="relative max-w-7xl mx-auto px-6 py-24 sm:py-32 lg:px-8 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-800/50 border border-indigo-700 mb-6 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-green-400 animate-pulse"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">Orion Intelligence System</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight mb-6 bg-clip-text text-transparent bg-gradient-to-r from-white to-indigo-200">
            Membangun Banjarnegara<br/>Tangguh & Cerdas
          </h1>
          <p className="text-lg sm:text-xl text-indigo-200 max-w-2xl mb-10 leading-relaxed">
            Sistem integrasi mitigasi bencana dan pemantauan wilayah berbasis IoT dan AI untuk keselamatan dan kesejahteraan bersama.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link href="/" className="px-8 py-4 bg-white text-indigo-900 rounded-2xl font-black uppercase tracking-wide hover:bg-indigo-50 transition-all shadow-xl hover:shadow-2xl hover:-translate-y-1 flex items-center gap-2">
              <Activity className="w-5 h-5" /> Buka Dashboard
            </Link>
            <Link href="/portal" className="px-8 py-4 bg-indigo-700/50 text-white border border-indigo-500 rounded-2xl font-black uppercase tracking-wide hover:bg-indigo-700 transition-all backdrop-blur-sm flex items-center gap-2">
              <Globe className="w-5 h-5" /> Portal Publik
            </Link>
          </div>
        </div>
      </div>

      {/* CONTENT SECTION */}
      <div className="max-w-7xl mx-auto px-6 py-20">
        
        {/* 1. PEMERINTAH */}
        <div className="mb-24">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-200">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black uppercase text-slate-800">Pemerintah Kabupaten</h2>
              <p className="text-slate-500 font-medium">Optimalisasi tata kelola dan respon cepat</p>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <Card 
              icon={<BarChart3 className="w-6 h-6 text-blue-600" />}
              title="Pengambilan Keputusan Berbasis Data"
              desc="Akses data real-time kondisi lapangan untuk kebijakan yang akurat dan terukur."
              color="bg-blue-50 border-blue-100"
            />
            <Card 
              icon={<BellRing className="w-6 h-6 text-blue-600" />}
              title="Respon Bencana Terpadu"
              desc="Sistem peringatan dini (EWS) mempercepat mobilisasi bantuan ke titik kritis."
              color="bg-blue-50 border-blue-100"
            />
            <Card 
              icon={<Map className="w-6 h-6 text-blue-600" />}
              title="Pemantauan Infrastruktur"
              desc="Monitoring aset daerah seperti jembatan, jalan, dan sungai secara digital 24/7."
              color="bg-blue-50 border-blue-100"
            />
          </div>
        </div>

        {/* 2. WARGA MASYARAKAT */}
        <div className="mb-24">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-green-600 flex items-center justify-center text-white shadow-lg shadow-green-200">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black uppercase text-slate-800">Warga Masyarakat</h2>
              <p className="text-slate-500 font-medium">Rasa aman dan kemudahan akses informasi</p>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <Card 
              icon={<Shield className="w-6 h-6 text-green-600" />}
              title="Peringatan Dini (EWS)"
              desc="Notifikasi instan saat level air sungai naik atau terdeteksi pergerakan tanah."
              color="bg-green-50 border-green-100"
            />
            <Card 
              icon={<Smartphone className="w-6 h-6 text-green-600" />}
              title="Pelaporan Mudah"
              desc="Laporkan kejadian bencana atau kerusakan fasilitas langsung dari HP via Portal."
              color="bg-green-50 border-green-100"
            />
            <Card 
              icon={<HeartHandshake className="w-6 h-6 text-green-600" />}
              title="Edukasi & Mitigasi"
              desc="Peta rawan bencana membantu warga lebih waspada dan siap siaga."
              color="bg-green-50 border-green-100"
            />
          </div>
        </div>

        {/* 3. PENDUDUK LUAR */}
        <div className="mb-10">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 rounded-2xl bg-amber-500 flex items-center justify-center text-white shadow-lg shadow-amber-200">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black uppercase text-slate-800">Penduduk Luar / Wisatawan</h2>
              <p className="text-slate-500 font-medium">Informasi akurat untuk mobilitas aman</p>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <Card 
              icon={<Map className="w-6 h-6 text-amber-600" />}
              title="Informasi Jalur Aman"
              desc="Ketahui kondisi jalan dan cuaca terkini sebelum melintasi wilayah Banjarnegara."
              color="bg-amber-50 border-amber-100"
            />
            <Card 
              icon={<MousePointerClick className="w-6 h-6 text-amber-600" />}
              title="Potensi Investasi"
              desc="Data tata guna lahan dan infrastruktur yang transparan menarik minat investor."
              color="bg-amber-50 border-amber-100"
            />
            <Card 
              icon={<Building2 className="w-6 h-6 text-amber-600" />}
              title="Referensi Riset"
              desc="Sumber data valid bagi akademisi dan peneliti studi kebencanaan."
              color="bg-amber-50 border-amber-100"
            />
          </div>
        </div>

      </div>

      {/* FOOTER */}
      <footer className="bg-white border-t border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/sungai/logo.png" alt="Logo" className="h-10 w-auto" />
            <div>
              <p className="font-black text-slate-800 uppercase">Orion Intelligence</p>
              <p className="text-xs text-slate-500">Banjarnegara Command Center</p>
            </div>
          </div>
          <p className="text-sm text-slate-400 font-medium">
            &copy; {new Date().getFullYear()} Pemerintah Kabupaten Banjarnegara. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

function Card({ icon, title, desc, color }: any) {
  return (
    <div className={`p-6 rounded-2xl border-2 ${color} hover:scale-105 transition-transform duration-300`}>
      <div className="mb-4 bg-white w-12 h-12 rounded-xl flex items-center justify-center shadow-sm border border-slate-100">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-slate-800 mb-2">{title}</h3>
      <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
    </div>
  )
}
