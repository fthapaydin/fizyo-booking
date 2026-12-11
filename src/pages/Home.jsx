import { useState, useEffect, useMemo } from 'react';
import { MapPin, Phone, Search, ArrowRight, ChevronDown } from 'lucide-react';
import { fetchPublicClinics } from '../lib/clinicScope';
import { TURKEY_CITIES } from '../lib/turkeyCities';
import {
  getMarketingSectorKey, setMarketingSectorKey, SECTOR_LIST, getClinicSectorConfig, isModuleEnabled
} from '../lib/sectorUtils';

const PANEL_URL = import.meta.env.VITE_PANEL_URL || 'https://fizyotim.com';
const tr = (v) => String(v || '').toLocaleLowerCase('tr-TR');

/**
 * Müşterinin işletme bulduğu dizin sayfası.
 * İşletmeye yönelik tanıtım, fiyat ve demo formu panelin karşılama sayfasında (fizyotim.com) durur.
 */
export default function Home({ onSelectClinic }) {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [query, setQuery] = useState('');
  const [sectorKey, setSectorKey] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('sektor') || params.get('sector') ? getMarketingSectorKey() : '';
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await fetchPublicClinics();
        if (alive) setClinics(list);
      } catch (err) {
        console.error('İşletmeler yüklenemedi:', err);
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const selectSector = (key) => {
    setSectorKey(key);
    if (key) {
      setMarketingSectorKey(key);
    } else {
      const url = new URL(window.location.href);
      url.searchParams.delete('sektor');
      window.history.replaceState({}, '', url.toString());
    }
  };

  // Filtrede yalnızca listede gerçekten bulunan alanlar gösterilir
  const sectorsInUse = useMemo(() => {
    const used = new Set(clinics.map((c) => getClinicSectorConfig(c).sectorKey));
    return SECTOR_LIST.filter((s) => used.has(s.id));
  }, [clinics]);

  const results = useMemo(() => {
    const q = tr(query).trim();
    return clinics.filter((c) => {
      if (sectorKey && getClinicSectorConfig(c).sectorKey !== sectorKey) return false;
      if (city && tr(c.city) !== tr(city)) return false;
      if (district && tr(c.district) !== tr(district)) return false;
      if (q && ![c.name, c.address, c.district].some((f) => tr(f).includes(q))) return false;
      return true;
    });
  }, [clinics, sectorKey, city, district, query]);

  const districts = TURKEY_CITIES.find((c) => c.name === city)?.districts || [];
  const hasFilter = Boolean(sectorKey || city || district || query);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center text-[12px] font-semibold">FT</span>
            <span className="text-[15px] font-semibold">Online randevu</span>
          </a>
          <a href={PANEL_URL} className="text-[13px] text-gray-500 hover:text-gray-800">
            İşletme girişi
          </a>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-white border-b border-gray-200">
          <div className="max-w-5xl mx-auto px-4 pt-10 pb-8">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight">Randevu alacağınız yeri bulun</h1>
            <p className="text-[15px] text-gray-500 mt-2 max-w-xl">
              Boş saatleri görün, size uyan saati seçin. Talebiniz işletme onaylayınca kesinleşir.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-[1fr_180px_180px] gap-2">
              <label className="relative">
                <span className="sr-only">İşletme ara</span>
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="İşletme adı veya semt"
                  className="input-field h-11 pl-9"
                />
              </label>
              <Select label="İl" value={city} onChange={(v) => { setCity(v); setDistrict(''); }}>
                <option value="">Tüm iller</option>
                {TURKEY_CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              </Select>
              <Select label="İlçe" value={district} onChange={setDistrict} disabled={!city}>
                <option value="">Tüm ilçeler</option>
                {districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
            </div>

            {sectorsInUse.length > 1 && (
              <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Alan">
                <Chip active={!sectorKey} onClick={() => selectSector('')}>Tümü</Chip>
                {sectorsInUse.map((s) => (
                  <Chip key={s.id} active={sectorKey === s.id} onClick={() => selectSector(s.id)}>{s.shortLabel}</Chip>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[14px] text-gray-500">
              {loading ? 'Yükleniyor…' : `${results.length} işletme`}
            </p>
            {hasFilter && !loading && (
              <button
                type="button"
                onClick={() => { setQuery(''); setCity(''); setDistrict(''); selectSector(''); }}
                className="text-[13px] text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                Filtreleri temizle
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-32 rounded-xl bg-white border border-gray-200 animate-pulse" />)}
            </div>
          ) : failed ? (
            <Empty title="Liste şu an yüklenemedi" text="Bağlantınızı kontrol edip sayfayı yenileyin." />
          ) : results.length === 0 ? (
            <Empty title="Sonuç yok" text="Farklı bir il, ilçe ya da arama deneyin." />
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {results.map((c) => <ClinicCard key={c.id} clinic={c} onSelect={() => onSelectClinic(c)} />)}
            </ul>
          )}
        </section>
      </main>

      <footer className="border-t border-gray-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col sm:flex-row justify-between gap-2 text-[13px] text-gray-500">
          <span>© {new Date().getFullYear()} Fizyotim</span>
          <a href={PANEL_URL} className="hover:text-gray-800">İşletmenizi listelemek ister misiniz?</a>
        </div>
      </footer>
    </div>
  );
}

function ClinicCard({ clinic, onSelect }) {
  const sector = getClinicSectorConfig(clinic);
  const bookingOpen = isModuleEnabled(clinic, 'online_booking');
  const place = [clinic.district, clinic.city].filter(Boolean).join(', ');

  return (
    <li className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col gap-4 hover:border-gray-300 transition-colors">
      <div className="flex items-start gap-3">
        {clinic.logo_url ? (
          <img src={clinic.logo_url} alt="" className="w-11 h-11 rounded-lg object-contain border border-gray-200 shrink-0" />
        ) : (
          <span className="w-11 h-11 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center text-[15px] font-semibold shrink-0">
            {clinic.name.charAt(0).toLocaleUpperCase('tr-TR')}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold truncate">{clinic.name}</h3>
          <p className="text-[13px] text-gray-500">{sector.shortLabel}</p>
        </div>
      </div>

      <div className="space-y-1 text-[13px] text-gray-500">
        {place && <p className="flex items-center gap-2"><MapPin size={14} className="shrink-0" />{place}</p>}
        {clinic.phone && <p className="flex items-center gap-2"><Phone size={14} className="shrink-0" />{clinic.phone}</p>}
      </div>

      <button
        type="button"
        onClick={onSelect}
        className={`mt-auto h-10 rounded-lg text-[14px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
          bookingOpen ? 'bg-emerald-700 hover:bg-emerald-800 text-white' : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
        }`}
      >
        {bookingOpen ? 'Boş saatleri gör' : 'İletişim bilgileri'}
        <ArrowRight size={15} />
      </button>
    </li>
  );
}

function Select({ label, value, onChange, disabled, children }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="input-field h-11 appearance-none pr-9 cursor-pointer disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
      >
        {children}
      </select>
      <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
    </label>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-8 px-3 rounded-full text-[13px] border transition-colors cursor-pointer ${
        active ? 'bg-emerald-700 border-emerald-700 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ title, text }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
      <p className="text-[15px] font-medium text-gray-800">{title}</p>
      <p className="text-[14px] text-gray-500 mt-1">{text}</p>
    </div>
  );
}
