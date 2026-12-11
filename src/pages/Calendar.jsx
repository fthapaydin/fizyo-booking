import { useState, useEffect, useMemo } from 'react';
import WeekCalendar from '../components/WeekCalendar';
import BookingModal from '../components/BookingModal';
import { 
  Activity, Clock, RefreshCw, ArrowLeft, Phone, MapPin, Stethoscope, User,
  Mail, ShieldCheck, CheckCircle2, Heart
} from 'lucide-react';
import { getSessionLocation, getSessionLocationMeta } from '../lib/sessionLocationUtils';
import { getClinicSectorConfig, buildDirectWhatsAppUrl, isModuleEnabled } from '../lib/sectorUtils';
import { loadClinicScope, loadBusySlots, lookupByPhone, localDateString } from '../lib/clinicScope';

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
      const since = new Date();
      since.setDate(since.getDate() - 7);
      const [scope, busy] = await Promise.all([
        loadClinicScope(clinic),
        loadBusySlots(clinic, localDateString(since))
      ]);
      setSessions(busy.sessions);
      setSessionRequests(busy.requests);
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

  const bookingOpen = isModuleEnabled(clinic, 'online_booking');

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <nav className="sticky top-0 z-40 bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Geri"
              className="w-9 h-9 rounded-lg text-gray-500 hover:bg-gray-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft size={17} />
            </button>
            {clinic?.logo_url ? (
              <img src={clinic.logo_url} alt="" className="w-9 h-9 rounded-lg object-contain border border-gray-200 shrink-0" />
            ) : (
              <span className="w-9 h-9 rounded-lg text-white flex items-center justify-center text-[13px] font-semibold shrink-0" style={{ backgroundColor: 'var(--color-emerald-700)' }}>
                {clinicName.charAt(0).toLocaleUpperCase('tr-TR')}
              </span>
            )}
            <div className="min-w-0">
              <span className="block text-[15px] font-semibold text-gray-900 leading-tight truncate">{clinicName}</span>
              <span className="block text-[12px] text-gray-500 truncate">
                {[sector.shortLabel, clinic?.district, clinic?.city].filter(Boolean).join(' · ')}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowLookup(true)}
              className="h-9 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[13px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <Clock size={14} className="text-gray-400" />
              <span className="hidden sm:inline">Randevumu sorgula</span>
              <span className="sm:hidden">Sorgula</span>
            </button>
            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={refreshing}
              aria-label="Yenile"
              title="Yenile"
              className="w-9 h-9 rounded-lg text-gray-500 hover:bg-gray-100 flex items-center justify-center disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </nav>

      <section className="max-w-6xl mx-auto px-4 pt-8 pb-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold text-gray-900">Randevu al</h1>
            <p className="text-[14px] text-gray-500 mt-1">
              Talebiniz {sector.businessSingular.toLocaleLowerCase('tr-TR')} tarafından onaylandığında size haber verilir.
            </p>
          </div>

          {bookingOpen && staff.length > 1 && (
            <label className="flex items-center gap-2.5">
              <span className="text-[13px] text-gray-500 whitespace-nowrap">{sector.staffSingular}</span>
              <select
                value={selectedTherapistId}
                onChange={(e) => setSelectedTherapistId(e.target.value)}
                className="h-10 pl-3 pr-8 rounded-lg border border-gray-200 bg-white text-[14px] text-gray-800 cursor-pointer"
              >
                <option value="all">Fark etmez</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {[s.title || sector.staffTitle, s.full_name].filter(Boolean).join(' ')}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 pb-16">
        {!bookingOpen ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <p className="text-[16px] font-medium text-gray-900">Bu işletme şu an online randevu almıyor</p>
            <p className="text-[14px] text-gray-500 mt-1.5">Randevu için doğrudan iletişime geçebilirsiniz.</p>
            {clinic?.phone && (
              <a href={`tel:${clinic.phone}`} className="inline-flex items-center gap-2 mt-5 h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[14px] font-medium">
                <Phone size={15} /> {clinic.phone}
              </a>
            )}
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center h-64 bg-white rounded-2xl border border-gray-200">
            <div className="flex items-center gap-3 text-[14px] text-gray-500">
              <span className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              Takvim yükleniyor…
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

      <footer className="border-t border-gray-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col sm:flex-row sm:items-start justify-between gap-6 text-[14px]">
          <div className="space-y-1.5">
            <p className="font-medium text-gray-900">{clinicName}</p>
            {clinic?.address && (
              <p className="flex items-start gap-2 text-gray-500"><MapPin size={15} className="mt-0.5 shrink-0" />{[clinic.address, clinic.district, clinic.city].filter(Boolean).join(', ')}</p>
            )}
            {clinic?.phone && (
              <a href={`tel:${clinic.phone}`} className="flex items-center gap-2 text-gray-500 hover:text-gray-800"><Phone size={15} />{clinic.phone}</a>
            )}
          </div>
          <p className="text-[12px] text-gray-400 sm:text-right">
            Online randevu: Fizyotim
          </p>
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
      // Sorgulama sunucuda yalnızca bu işletme içinde yapılır; isim maskeli döner, not içermez.
      const found = await lookupByPhone(clinic, cleaned);
      if (!found?.found) {
        setResults({ patient: null, items: [], stats: null });
        return;
      }
      const patient = { full_name: found.masked_name || '', total_sessions: found.total_sessions };
      const allSessions = found.sessions || [];
      const allRequests = found.requests || [];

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
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer text-xs font-semibold"></button>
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
                        <span className="text-[10px] font-bold text-slate-400 block tracking-wider">Toplam</span>
                        <span className="text-base font-black text-slate-900 font-mono block leading-tight mt-0.5">
                          {results.stats.total}
                        </span>
                        <span className="text-[9px] text-slate-500 block">Paket Seans</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] font-bold text-slate-400 block tracking-wider">Tamamlanan</span>
                        <span className="text-base font-black text-slate-900 font-mono block leading-tight mt-0.5">
                          {results.stats.completed}
                        </span>
                        <span className="text-[9px] text-slate-500 block">Gerçekleşen</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-900 text-white border border-slate-900 shadow-2xs">
                        <span className="text-[10px] font-bold text-slate-300 block tracking-wider">Kalan</span>
                        <span className="text-base font-black text-white font-mono block leading-tight mt-0.5">
                          {results.stats.remaining}
                        </span>
                        <span className="text-[9px] text-slate-300 block font-medium">Kullanılabilir</span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] font-bold text-slate-400 block tracking-wider">Bekleyen</span>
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
                  <span className="text-[11px] font-bold tracking-wider text-slate-400">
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
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold  tracking-wider ${
                              isApproved ? 'bg-slate-100 text-slate-800' :
                              isPending ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                              isDone ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                              'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}>
                              {isApproved ? '● Onaylandı' : isPending ? '● Onay Bekliyor' : isDone ? '✓ Tamamlandı' : 'Reddedildi'}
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
