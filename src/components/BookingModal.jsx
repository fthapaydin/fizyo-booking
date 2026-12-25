import { useState, useEffect } from 'react';
import { lookupByPhone, createBookingRequest } from '../lib/clinicScope';
import { X, Phone, ListChecks, MessageSquare, CheckCircle, AlertTriangle, UserCheck, User, Sparkles } from 'lucide-react';
import { getClinicSchedule, isBreakSlot } from '../lib/scheduleUtils';
import { availableStaff, eligibleStaff, rowsNear, treatmentFits } from '../lib/availability';
import { encodeSessionNotes, getClinicLocations, getSessionLocationMeta } from '../lib/sessionLocationUtils';
import { getClinicSectorConfig } from '../lib/sectorUtils';

function maskFullName(name) {
  if (!name) return '';
  return String(name).trim().split(/\s+/).map(p => p[0] + '***').join(' ');
}

export default function BookingModal({ clinic, slot, treatments, staff = [], sessions = [], sessionRequests = [], defaultTherapistId = '', onClose, onSuccess }) {
  const sector = getClinicSectorConfig(clinic);
  const availableLocations = getClinicLocations(clinic);
  const [locationType, setLocationType] = useState(() => availableLocations[0]?.id || 'klinik');
  
  // Seçilen saatte hangi hizmet sığıyor, kim boş? (son karar sunucuda)
  const slotContext = {
    date: slot.date,
    time: slot.time,
    staff,
    clinic,
    treatments,
    busyRows: rowsNear([...sessions, ...sessionRequests.filter((r) => r.status === 'bekliyor')], slot.date)
  };
  const fits = (treatment, therapistId = '') => treatmentFits({ ...slotContext, treatment, therapistId });
  const freeFor = (treatment) => availableStaff({ ...slotContext, treatment });

  const [form, setForm] = useState({
    phone: '',
    full_name: '',
    treatment_id: (treatments.find((t) => fits(t, defaultTherapistId)) || treatments.find((t) => fits(t)))?.id || '',
    therapist_id: defaultTherapistId || '',
    notes: '',
  });

  const [isNewPatient, setIsNewPatient] = useState(false);
  const [checkedPatientName, setCheckedPatientName] = useState('');
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const selectedTreatment = treatments.find((t) => t.id === form.treatment_id);
  const freeIds = freeFor(selectedTreatment).map((s) => s.id);

  // Telefon 11 hane olduğunda sistemde var mı sessizce kontrol et
  useEffect(() => {
    const cleaned = form.phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('05')) {
      const last10 = cleaned.slice(-10);
      setCheckingPhone(true);
      lookupByPhone(clinic, cleaned)
        .then((data) => {
          if (data?.found) {
            // KVKK: telefon numarasını yazan herkese kayıtlı kişinin tam adını gösterme / forma doldurma.
            setIsNewPatient(false);
            setCheckedPatientName(data.masked_name || '');
          } else {
            setIsNewPatient(true);
            setCheckedPatientName('');
          }
        })
        .catch(() => {})
        .finally(() => setCheckingPhone(false));
    } else {
      setIsNewPatient(false);
      setCheckedPatientName('');
    }
  }, [form.phone]);

  const handlePhone = (e) => {
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 11);
    set('phone', cleaned);
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleaned = form.phone.replace(/\D/g, '');
    if (!cleaned.startsWith('05') || cleaned.length !== 11) {
      setError('Telefon numarası "05" ile başlamalı ve tam 11 haneli olmalıdır (Örn: 05XXXXXXXXX).');
      return;
    }

    if (isNewPatient && !form.full_name.trim()) {
      setError(`Lütfen adınızı ve soyadınızı giriniz.`);
      return;
    }

    if (!form.treatment_id) {
      setError(`Lütfen bir ${sector.serviceSingular.toLocaleLowerCase('tr-TR')} seçiniz.`);
      return;
    }

    if (staff.length > 1 && !form.therapist_id) {
      setError(`Lütfen ${sector.staffSingular.toLocaleLowerCase('tr-TR')} seçiniz.`);
      return;
    }

    if (!fits(selectedTreatment, form.therapist_id)) {
      setError('Bu saat, seçtiğiniz hizmetin süresi için uygun değil. Başka bir saat seçin.');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Mola saati kontrolü (kullanıcıya erken geri bildirim; asıl kontroller sunucuda)
      const clinicSchedule = getClinicSchedule(clinic);
      if (isBreakSlot(slot.time, clinicSchedule)) {
        setError(`Seçtiğiniz saat mola saatine denk geliyor. Lütfen başka bir saat seçiniz.`);
        setSubmitting(false);
        return;
      }

      // 2. Geçmiş tarih ve saat kontrolü
      const slotDateTime = new Date(`${slot.date}T${slot.time}`);
      if (slotDateTime <= new Date()) {
        setError('Geçmiş bir tarih veya saat için randevu talebi oluşturulamaz.');
        setSubmitting(false);
        return;
      }

      // 3. Talep sunucuda oluşturulur: müşteri kaydı, bekleyen talep sınırı,
      //    aynı slot kontrolü ve personel/hizmetin bu işletmeye ait olması orada denetlenir.
      const locMeta = getSessionLocationMeta(locationType, clinic);
      const finalNotes = encodeSessionNotes(form.notes, locationType, locMeta?.label);
      await createBookingRequest(clinic, {
        fullName: form.full_name.trim(),
        phone: cleaned,
        treatmentId: form.treatment_id,
        therapistId: form.therapist_id || (staff.length === 1 ? staff[0].id : null),
        date: slot.date,
        time: slot.time,
        notes: finalNotes || null,
        complaint: form.notes || null
      });

      onSuccess({
        ...form,
        location_type: locationType,
        full_name: checkedPatientName || form.full_name.trim(),
        phone: cleaned,
        slot
      });
    } catch (err) {
      console.error(err);
      setError(err.message || 'Bir hata oluştu, lütfen tekrar deneyin.');
    } finally {
      setSubmitting(false);
    }
  };

  const formattedDate = new Date(slot.date).toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const quickTags = sector.quickTags || [
    'Bel / Fıtık', 'Boyun Ağrısı', 'Diz & Menisküs', 
    'Omuz / Kol', 'Postür & Skolyoz', 'Genel Kontrol'
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 md:p-8 z-10 animate-in zoom-in-95 duration-200 border border-gray-100 max-h-[90vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-5 top-5 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[12px] font-medium mb-2">
            <span>{formattedDate} • {slot.time}</span>
          </div>
          <h2 className="text-[18px] font-semibold text-gray-900">Randevu talebi</h2>
          <p className="text-[13px] text-gray-500 mt-0.5">
            Bilgilerinizi yazın, onaylandığında size haber verilir.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-900 text-[12px] flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Telefon Numarası */}
          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
              Cep Telefonu Numaranız <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="tel"
                required
                placeholder="05XXXXXXXXX"
                value={form.phone}
                onChange={handlePhone}
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100 transition-all font-mono"
              />
            </div>

            {/* Kayıtlı / Yeni Danışan Durum Bildirimi */}
            {checkingPhone ? (
              <p className="text-[11px] text-slate-400 mt-1.5">Numara kontrol ediliyor...</p>
            ) : checkedPatientName ? (
              <div className="mt-1.5 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center justify-between">
                <span>✓ Kayıtlı {sector.clientSingular}: <strong>{checkedPatientName}</strong></span>
              </div>
            ) : isNewPatient ? (
              <div className="mt-1.5 p-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] flex items-center gap-1.5">
                <Sparkles size={13} className="text-blue-600 shrink-0" />
                <span>İlk randevunuz! Lütfen aşağıya adınızı ve soyadınızı giriniz.</span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-1.5">
                Daha önce geldiyseniz aynı numarayı yazın.
              </p>
            )}
          </div>

          {/* Yeni Danışan / Hasta İse Ad Soyad Alanı */}
          {isNewPatient && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-150">
              <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
                Adınız ve Soyadınız <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  required
                  placeholder="Örn: Ahmet Yılmaz"
                  value={form.full_name}
                  onChange={e => set('full_name', e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-blue-300 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100 transition-all bg-blue-50/20"
                />
              </div>
            </div>
          )}

          {/* Tedavi / Hizmet / Ders Seçimi */}
          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
              {sector.serviceSingular} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <ListChecks size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <select
                required
                value={form.treatment_id}
                onChange={e => {
                  const newTrId = e.target.value;
                  const free = freeFor(treatments.find(t => t.id === newTrId));
                  const newThId = free.some(s => s.id === form.therapist_id) ? form.therapist_id : '';
                  setForm(prev => ({ ...prev, treatment_id: newTrId, therapist_id: newThId }));
                }}
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 text-[13px] text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100 transition-all bg-white appearance-none cursor-pointer"
              >
                <option value="">Seçin</option>
                {treatments.map(t => (
                  <option key={t.id} value={t.id} disabled={!fits(t)}>
                    {t.name} ({t.duration_minutes} dk) — {t.price} ₺{fits(t) ? '' : ' · bu saate sığmıyor'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Uzman / Eğitmen Tercihi */}
          {staff.length > 0 && (
            <div>
              <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
                {sector.staffSingular} {staff.length > 1 ? <span className="text-red-500">*</span> : '(isteğe bağlı)'}
              </label>
              <div className="relative">
                <UserCheck size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <select
                  required={staff.length > 1}
                  value={form.therapist_id}
                  onChange={e => set('therapist_id', e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-gray-200 text-[13px] text-gray-800 focus:outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100 transition-all bg-white appearance-none cursor-pointer"
                >
                  <option value="">{staff.length > 1 ? `${sector.staffSingular} seçin` : 'Fark etmez'}</option>
                  {eligibleStaff(selectedTreatment, staff, clinic).map(s => {
                    const isFree = freeIds.includes(s.id);
                    return (
                      <option key={s.id} value={s.id} disabled={!isFree}>
                        {s.full_name} ({s.title || sector.staffTitle}){isFree ? '' : ' · dolu'}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          {/* Hizmet Yeri Tercihi */}
          {availableLocations.length > 1 && (
            <div>
              <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
                Yer
              </label>
              <div className={`grid gap-2 ${availableLocations.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {availableLocations.map((loc) => {
                  const isSelected = locationType === loc.id || locationType === loc.label;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setLocationType(loc.id)}
                      className={`h-10 px-3 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center text-[12px] font-semibold select-none ${
                        isSelected
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="truncate">{loc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Hızlı Şikayet / Konu / Hedef Seçimi */}
          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-1.5">
              {sector.complaintLabel}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {quickTags.map((tag) => {
                const isSelected = form.notes?.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        set('notes', form.notes.replace(tag, '').trim());
                      } else {
                        const current = form.notes ? `${form.notes}, ${tag}` : tag;
                        set('notes', current);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <MessageSquare size={16} className="absolute left-3.5 top-3 text-gray-400" />
              <textarea
                rows={2}
                placeholder={'Eklemek istediğiniz bir not varsa yazın'}
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100 transition-all resize-none"
              />
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 mt-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[14px] font-medium transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>İletiliyor...</span>
              </>
            ) : (
              <>
                <CheckCircle size={17} />
                <span>Talebi gönder</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
