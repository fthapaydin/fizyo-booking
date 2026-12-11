import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import WeekCalendar from '../components/WeekCalendar';
import BookingModal from '../components/BookingModal';
import { 
  Activity, Clock, RefreshCw, ArrowLeft, Phone, MapPin, Stethoscope, User,
  Mail, ShieldCheck, CheckCircle2, Heart
} from 'lucide-react';
import { getSessionLocation, getSessionLocationMeta } from '../lib/sessionLocationUtils';
import { getClinicSectorConfig, buildDirectWhatsAppUrl } from '../lib/sectorUtils';
import { loadClinicScope, activityFilter, localDateString } from '../lib/clinicScope';

export default function Calendar({ clinic, onSuccess, onBack }) {
  const sector = getClinicSectorConfig(clinic);
  const [sessions, setSessions] = useState([]);
  const [sessionRequests, setSessionRequests] = useState([]);
  const [treatments, setTreatments] = useState([]);
  const [staff, setStaff] = useState([]);
  const [selectedTherapistId, setSelectedTherapistId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [showLookup, setShowLookup] = useState(false);

  const clinicName = clinic?.name || `${sector.businessSingular} Merkezi`;
  const clinicPhone = clinic?.phone || '0555 555 55 55';
  const clinicAddress = clinic?.address || 'Merkez';
  const themeColor = clinic?.theme_color || '#059669';

  const fetchData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      // Yalnızca bu işletmenin personeli/hizmetleri ve doluluk bilgisi çekilir.
      // Seans/talep için hasta bilgisi içeren kolonlar (patient_id, notes) istenmez.
      const scope = await loadClinicScope(clinic);
      const filter = activityFilter(scope);
      const since = new Date();
      since.setDate(since.getDate() - 7);
      const sinceStr = localDateString(since);

      let sRes = { data: [] };
      let rRes = { data: [] };
      if (filter) {
        [sRes, rRes] = await Promise.all([
          supabase.from('sessions')
            .select('id, session_date, session_time, therapist_id, treatment_id, status')
            .or(filter)
            .gte('session_date', sinceStr),
          supabase.from('session_requests')
            .select('id, requested_date, requested_time, therapist_id, treatment_id, status')
            .or(filter)
            .gte('requested_date', sinceStr)
        ]);
      }
      setSessions(sRes.data || []);
      setSessionRequests(rRes.data || []);
      setTreatments(scope.treatments);
      setStaff(scope.staff);
    } catch (err) {
      console.error('Takvim verisi yüklenirken hata:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(), 30000);
    return () => clearInterval(interval);
  }, [clinic?.id]);

  // Therapist-scoped sessions
  const filteredSessions = useMemo(() => {
    if (selectedTherapistId === 'all') return sessions;
    return sessions.filter((s) => !s.therapist_id || s.therapist_id === selectedTherapistId);
  }, [sessions, selectedTherapistId]);

  const filteredRequests = useMemo(() => {
    if (selectedTherapistId === 'all') return sessionRequests;
    return sessionRequests.filter((r) => !r.therapist_id || r.therapist_id === selectedTherapistId);
  }, [sessionRequests, selectedTherapistId]);

  const handleSuccess = (bookingInfo) => {
    setSelectedSlot(null);
    fetchData();
    onSuccess(bookingInfo);
  };

  return (
    <div className="min-h-screen bg-[#fafbfc] font-[Inter] antialiased text-slate-900 selection:bg-emerald-600 selection:text-white">

      {/* Navbar */}
      <nav className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-all cursor-pointer"
            >
              <ArrowLeft size={15} />
              Geri
            </button>
            <div className="flex items-center gap-2.5">
              {clinic?.logo_url ? (
                <img src={clinic.logo_url} alt="Logo" className="w-8 h-8 rounded-xl object-contain shadow-2xs border border-slate-200" />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center text-white shrink-0 font-black text-[13px] tracking-tight">
                  {sector.icon || 'FT'}
                </div>
              )}
              <div>
                <span className="text-[14px] font-bold text-slate-900 block leading-tight">{clinicName}</span>
                <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider block leading-tight">
                  {sector.shortLabel.toUpperCase()} &amp; ONLİNE RANDEVU SİSTEMİ
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowLookup(true)}
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold transition-all cursor-pointer shadow-2xs"
            >
              <Clock size={14} className="text-slate-600" />
              <span>Randevu Durumu Sorgula</span>
            </button>
            <button
              onClick={() => fetchData(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-600 transition-all disabled:opacity-50 cursor-pointer shadow-2xs"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Yenile</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Page Header & Staff Filter */}
      <section className="max-w-6xl mx-auto px-4 pt-8 pb-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-1">Haftalık Seans Takvimi</h1>
            <p className="text-[13px] text-slate-500">
              Müsait yeşil kutulara tıklayarak 1 dakikada adınıza randevu talebi oluşturun.
            </p>
          </div>

          {/* Staff Selection Selector */}
          {staff.length > 0 && (
            <div className="flex items-center gap-2.5 bg-white p-2 px-3.5 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[12px] font-semibold text-slate-500 whitespace-nowrap">{sector.staffSingular}:</span>
              <select
                value={selectedTherapistId}
                onChange={(e) => setSelectedTherapistId(e.target.value)}
                className="text-[12px] font-bold text-slate-900 bg-transparent outline-none cursor-pointer pr-2"
              >
                <option value="all">Fark Etmez / Tüm {sector.staffPlural}</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.title || sector.staffTitle})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Calendar */}
      <section className="max-w-6xl mx-auto px-4 pb-20">
        {loading ? (
          <div className="flex items-center justify-center h-64 bg-white rounded-3xl border border-gray-100">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 border-[3px] border-teal-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-[13px] text-gray-400">Takvim yükleniyor...</p>
            </div>
          </div>
        ) : (
          <WeekCalendar
            sessions={filteredSessions}
            sessionRequests={filteredRequests}
            onSlotClick={setSelectedSlot}
            clinic={clinic}
          />
        )}
      </section>

      {/* ─── CORPORATE FOOTER ─── */}
      <footer className="mt-16 bg-slate-900 text-slate-300 border-t border-slate-800">
        {/* Top Trust Bar */}
        <div className="border-b border-slate-800/80 bg-slate-950/50 py-4 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-[12px]">
            <div className="flex items-center gap-6 flex-wrap">
              <span className="flex items-center gap-2 text-emerald-400 font-medium">
                <ShieldCheck size={16} />
                <span>KVKK Uyumlu &amp; Güvenli Randevu</span>
              </span>
              <span className="flex items-center gap-2 text-slate-400">
                <CheckCircle2 size={16} className="text-teal-400" />
                <span>256-Bit SSL Uçtan Uca Şifreli İletişim</span>
              </span>
              <span className="flex items-center gap-2 text-slate-400">
                <Clock size={16} className="text-amber-400" />
                <span>Anlık Onay &amp; Bildirim Sistemi</span>
              </span>
            </div>
            <div className="text-slate-400 text-[11px]">
              {sector.shortLabel} Online Randevu Altyapısı v2.5
            </div>
          </div>
        </div>

        {/* Main Footer Content */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            
            {/* 1. İşletme Hakkında */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-emerald-900/30">
                  <Activity size={18} />
                </div>
                <div>
                  <h4 className="text-[15px] font-bold text-white tracking-tight">{clinicName}</h4>
                  <span className="text-[11px] text-emerald-400 font-medium">{sector.badge}</span>
                </div>
              </div>
              <p className="text-[12px] text-slate-400 leading-relaxed">
                Uzman {sector.staffSingular.toLowerCase()} kadromuz ile alanında kanıta dayalı, modern ve bireye özel seans yaklaşımları sunuyoruz.
              </p>
              <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-400">
                <Heart size={13} className="text-rose-400" />
                <span>Sağlıklı ve kaliteli bir yaşam için yanınızdayız.</span>
              </div>
            </div>

            {/* 2. Hizmet Alanlarımız */}
            <div className="space-y-3">
              <h4 className="text-[13px] font-bold uppercase tracking-wider text-slate-200">
                {sector.servicePlural} Alanlarımız
              </h4>
              <ul className="space-y-2 text-[12px] text-slate-400">
                {treatments.length > 0 ? (
                  treatments.slice(0, 5).map(t => (
                    <li key={t.id} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="hover:text-white transition-colors">{t.name}</span>
                    </li>
                  ))
                ) : (
                  (sector.sampleServices || []).slice(0, 5).map((srv, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="hover:text-white transition-colors">{srv.name}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>

            {/* 3. İletişim & Ulaşım */}
            <div className="space-y-3">
              <h4 className="text-[13px] font-bold uppercase tracking-wider text-slate-200">
                İletişim &amp; Ulaşım
              </h4>
              <div className="space-y-2.5 text-[12px]">
                <a 
                  href={`tel:${clinicPhone.replace(/\s+/g, '')}`}
                  className="flex items-start gap-2.5 text-slate-300 hover:text-emerald-400 transition-colors group"
                >
                  <Phone size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-white">{clinicPhone}</div>
                    <div className="text-[11px] text-slate-500">Telefon / Randevu Hattı</div>
                  </div>
                </a>

                <div className="flex items-start gap-2.5 text-slate-300">
                  <Mail size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <a href={`mailto:${clinic?.email || 'fatalsoft.inc@gmail.com'}`} className="hover:text-emerald-400 transition-colors">
                    {clinic?.email || 'fatalsoft.inc@gmail.com'}
                  </a>
                </div>

                <div className="flex items-start gap-2.5 text-slate-300">
                  <MapPin size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span className="leading-snug">
                    {clinicAddress || 'Merkez Mahallesi'}, {clinic?.district || ''} / {clinic?.city || 'İstanbul'}
                  </span>
                </div>

                <div className="flex items-start gap-2.5 text-slate-300 pt-1">
                  <Clock size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-white font-medium">Pzt - Cmt: {clinic?.work_start_time || '08:00'} – {clinic?.work_end_time || '20:00'}</div>
                    <div className="text-[11px] text-slate-500">Pazar Günleri Kapalıdır</div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Geliştirici & Altyapı */}
            <div className="space-y-3">
              <h4 className="text-[13px] font-bold uppercase tracking-wider text-slate-200">
                Geliştirici &amp; Altyapı
              </h4>
              <p className="text-[12px] text-slate-400 leading-relaxed">
                Bu randevu sistemi, <strong className="text-white font-medium">FatalSoft</strong> bulut teknolojisi ile kesintisiz ve yüksek güvenlik standartlarında çalışmaktadır.
              </p>
              <div className="pt-2 border-t border-slate-800 space-y-1.5 text-[12px]">
                <div className="text-slate-300 font-medium">FatalSoft Bilişim Teknolojileri</div>
                <a 
                  href="mailto:fatalsoft.inc@gmail.com?subject=Randevu%20Sistemi%20Bilgi%20Talebi" 
                  className="inline-flex items-center gap-1.5 text-slate-400 hover:text-emerald-400 transition-colors"
                >
                  <Mail size={13} className="text-emerald-500" />
                  <span>fatalsoft.inc@gmail.com</span>
                </a>
              </div>
            </div>

          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="border-t border-slate-800/80 py-6 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
            <div>
              © 2026 <strong className="text-slate-400">{clinicName}</strong>. Tüm hakları saklıdır.
            </div>
            <div className="flex items-center gap-4 text-slate-400">
              <span className="hover:text-white cursor-pointer transition-colors">KVKK &amp; Gizlilik</span>
              <span>•</span>
              <span className="hover:text-white cursor-pointer transition-colors">{sector.clientSingular} Hakları</span>
              <span>•</span>
              <span className="hover:text-white cursor-pointer transition-colors">Kullanım Koşulları</span>
            </div>
            <div>
              Powered by <strong className="text-slate-300">FatalSoft</strong>
            </div>
          </div>
        </div>
      </footer>

      {/* Booking Modal */}
      {selectedSlot && (
        <BookingModal
          clinic={clinic}
          slot={selectedSlot}
          treatments={treatments}
          staff={staff}
          defaultTherapistId={selectedTherapistId !== 'all' ? selectedTherapistId : ''}
          onClose={() => setSelectedSlot(null)}
          onSuccess={handleSuccess}
        />
      )}

      {/* Lookup Modal */}
      {showLookup && (
        <LookupModal clinic={clinic} sector={sector} onClose={() => setShowLookup(false)} />
      )}
    </div>
  );
}

function maskName(name) {
  if (!name) return 'Değerli Danışanımız';
  return name.trim().split(/\s+/).map(part => {
    if (part.length <= 2) return part[0] + '*';
    return part.substring(0, 2) + '*'.repeat(Math.min(4, Math.max(2, part.length - 2)));
  }).join(' ');
}

function maskTreatment(name) {
  if (!name) return 'Randevu Seansı';
  return name.trim().split(/\s+/).map(part => {
    if (part.length <= 2) return part;
    return part.substring(0, 2) + '*'.repeat(Math.min(3, Math.max(2, part.length - 2)));
  }).join(' ');
}

function maskTherapist(name) {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  return parts.map(part => {
    if (part.toLowerCase().startsWith('dr') || part.toLowerCase().startsWith('fzt') || part.toLowerCase().startsWith('dyt')) return part;
    return part[0] + '***';
  }).join(' ');
}

function LookupModal({ clinic, sector, onClose }) {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState('');

  const handleSearch = async (e) => {
    e.preventDefault();
    setSearchError('');
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length < 10) {
      setSearchError('Lütfen en az 10 haneli geçerli bir telefon numarası giriniz.');
      return;
    }

    const last10 = cleaned.slice(-10);

    setLoading(true);
    setSearched(true);
    try {
      const { data: patient, error: pErr } = await supabase
        .from('patients')
        .select('id, full_name, phone, total_sessions')
        .ilike('phone', `%${last10}%`)
        .limit(1)
        .maybeSingle();

      if (pErr) throw pErr;

      if (!patient) {
        setResults({ patient: null, items: [], stats: null });
        return;
      }

      // Geçmiş yalnızca BU işletmeye ait kayıtlardan gösterilir.
      const lookupFilter = activityFilter(await loadClinicScope(clinic));
      if (!lookupFilter) {
        setResults({ patient: null, items: [], stats: null });
        return;
      }

      const [sRes, rRes] = await Promise.all([
        supabase
          .from('sessions')
          .select('id, session_date, session_time, status, notes, treatment:treatments(name), therapist:staff(full_name)')
          .eq('patient_id', patient.id)
          .or(lookupFilter)
          .order('session_date', { ascending: false }),
        supabase
          .from('session_requests')
          .select('id, requested_date, requested_time, status, notes, rejection_reason, treatment:treatments(name), therapist:staff(full_name)')
          .eq('patient_id', patient.id)
          .or(lookupFilter)
          .order('created_at', { ascending: false })
      ]);

      const allSessions = sRes.data || [];
      const allRequests = rRes.data || [];

      // Bu işletmede hiç kaydı yoksa, başka işletmede kayıtlı olduğunu da belli etme.
      if (allSessions.length === 0 && allRequests.length === 0) {
        setResults({ patient: null, items: [], stats: null });
        return;
      }

      const totalPlanned = Number(patient.total_sessions) > 0 ? Number(patient.total_sessions) : 10;
      const completedSessions = allSessions.filter(s => s.status === 'tamamlandi').length;
      const pendingSessions = allSessions.filter(s => s.status === 'bekliyor').length + 
                              allRequests.filter(r => r.status === 'bekliyor').length;
      const remainingSessions = Math.max(0, totalPlanned - completedSessions);

      const items = [
        ...allSessions.map(s => ({ ...s, date: s.session_date, time: s.session_time, type: 'session' })),
        ...allRequests.map(r => ({ ...r, date: r.requested_date, time: r.requested_time, type: 'request' }))
      ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      setResults({ 
        patient, 
        items,
        stats: {
          total: totalPlanned,
          completed: completedSessions,
          remaining: remainingSessions,
          pending: pendingSessions
        }
      });
    } catch (err) {
      console.error('Sorgulama hatası:', err);
      setSearchError('Sorgulama yapılırken bağlantı hatası oluştu. Lütfen tekrar deneyiniz.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 md:p-8 z-10 animate-in zoom-in-95 duration-200 border border-gray-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
          <div>
            <h3 className="text-base font-bold text-gray-900">Randevu Durumu Sorgula</h3>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer text-xs font-semibold">✕</button>
        </div>

        <form onSubmit={handleSearch} className="space-y-3 mb-4">
          <label className="block text-[12px] font-semibold text-gray-600">Kayıtlı Telefon Numaranız</label>
          <div className="flex gap-2">
            <input
              type="tel"
              required
              placeholder="05XXXXXXXXX"
              value={phone}
              onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
              className="flex-1 h-11 px-3.5 rounded-xl border border-gray-200 text-[13px] font-mono outline-none focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
            />
            <button
              type="submit"
              disabled={loading}
              className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? '...' : 'Sorgula'}
            </button>
          </div>
        </form>

        {searchError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-[12px] text-rose-700 mb-4">
            <span>{searchError}</span>
          </div>
        )}

        {searched && !searchError && (
          <div className="space-y-3">
            {!results?.patient ? (
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-center text-[13px] text-gray-500">
                Bu telefon numarasına ait kayıtlı bir {sector?.clientSingular?.toLowerCase() || 'kişi'} veya randevu bulunamadı.
              </div>
            ) : (
              <div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 mb-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-gray-900">
                      Sayın {maskName(results.patient.full_name)}
                    </span>
                    <span className="text-[10px] text-slate-700 font-semibold bg-slate-200/80 px-2 py-0.5 rounded">
                      Kayıtlı {sector?.clientSingular || 'Danışan'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    KVKK Güvenliği: Kişisel verileriniz ve randevu detaylarınız maskelenmiştir.
                  </p>
                </div>

                {results.stats && (
                  <div className="mb-3 space-y-2">
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Toplam</span>
                        <span className="text-base font-black text-slate-900 font-mono block leading-tight mt-0.5">
                          {results.stats.total}
                        </span>
                        <span className="text-[9px] text-slate-500 block">Paket Seans</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Tamamlanan</span>
                        <span className="text-base font-black text-slate-900 font-mono block leading-tight mt-0.5">
                          {results.stats.completed}
                        </span>
                        <span className="text-[9px] text-slate-500 block">Gerçekleşen</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-900 text-white border border-slate-900 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-slate-300 block tracking-wider">Kalan</span>
                        <span className="text-base font-black text-white font-mono block leading-tight mt-0.5">
                          {results.stats.remaining}
                        </span>
                        <span className="text-[9px] text-slate-300 block font-medium">Kullanılabilir</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Bekleyen</span>
                        <span className="text-base font-black text-slate-900 font-mono block leading-tight mt-0.5">
                          {results.stats.pending}
                        </span>
                        <span className="text-[9px] text-slate-500 block">Planlanan</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600">
                      <span className="font-medium text-slate-700">Seans Tamamlanma Durumu:</span>
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-slate-900 rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.round((results.stats.completed / (results.stats.total || 1)) * 100))}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-slate-900 text-[11px]">
                          %{Math.min(100, Math.round((results.stats.completed / (results.stats.total || 1)) * 100))}
                        </span>
                      </div>
                    </div>

                    {results.stats.remaining === 0 && (
                      <div className="p-2.5 rounded-xl bg-slate-900 text-white text-[11px] text-center font-medium shadow-2xs">
                        Bu döneme ait seans paketiniz tamamlanmıştır. Yeni seans paketi tanımlatmak için lütfen merkezimiz ile iletişime geçiniz.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Randevu Geçmişi &amp; Talepler ({results.items.length})
                  </span>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {results.items.length === 0 ? (
                    <p className="text-[12px] text-gray-400 text-center py-4">Henüz bir randevu kaydınız bulunmuyor.</p>
                  ) : (
                    results.items.map((item, i) => {
                      const isApproved = item.status === 'onaylandi';
                      const isPending = item.status === 'bekliyor';
                      const isDone = item.status === 'tamamlandi';
                      const isRejected = item.status === 'reddedildi';

                      return (
                        <div key={i} className="p-3 rounded-xl border border-gray-200/90 bg-white text-[12px] space-y-1.5 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-gray-900">
                                {maskTreatment(item.treatment?.name)}
                              </span>
                              {(() => {
                                const locMeta = getSessionLocationMeta(getSessionLocation(item.notes));
                                return (
                                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${locMeta.badgeClass}`}>
                                    {locMeta.icon} {locMeta.label}
                                  </span>
                                );
                              })()}
                            </div>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              isApproved ? 'bg-slate-100 text-slate-800' :
                              isPending ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                              isDone ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                              'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}>
                              {isApproved ? '● Onaylandı' : isPending ? '● Onay Bekliyor' : isDone ? '✓ Tamamlandı' : '✕ Reddedildi'}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-500 flex items-center justify-between">
                            <span className="font-mono text-slate-700">{item.date} · {item.time?.substring(0, 5)}</span>
                            {item.therapist?.full_name && <span className="text-slate-600 font-medium">{maskTherapist(item.therapist.full_name)}</span>}
                          </div>

                          {/* Danışan Self-Service Randevu Değişikliği / İptal Aksiyonları */}
                          {(isApproved || isPending) && clinic?.phone && (
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                              <a
                                href={buildDirectWhatsAppUrl(
                                  clinic.phone,
                                  `Merhaba, ${clinic.name || 'Merkeziniz'} bünyesindeki ${item.date} saat ${item.time?.substring(0, 5)} randevumun gün veya saatini müsait başka bir zamana ertelemek/değiştirmek istiyorum.`
                                )}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-1 rounded-md text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                              >
                                Saat Değiştir
                              </a>
                              <a
                                href={buildDirectWhatsAppUrl(
                                  clinic.phone,
                                  `Merhaba, ${clinic.name || 'Merkeziniz'} bünyesindeki ${item.date} saat ${item.time?.substring(0, 5)} randevuma katılamayacağım için iptal edilmesini rica ediyorum.`
                                )}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-1 rounded-md text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors"
                              >
                                İptal Talebi
                              </a>
                            </div>
                          )}

                          {item.rejection_reason && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 p-2 rounded-lg mt-1">
                              Randevu durumu için lütfen merkezimiz ile iletişime geçiniz.
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
