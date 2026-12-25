import { supabase } from './supabase';

/**
 * Herkese açık rezervasyon sitesinin veritabanı erişimi.
 *
 * Faz 1 ile tablolarda RLS açık: anonim kullanıcı tablolara doğrudan erişemez.
 * Site yalnızca SECURITY DEFINER RPC'leri çağırır (rezervasyon_app/supabase/migrations/20261211_01_faz1_guvenlik.sql):
 * bunlar yalnızca gerekli kolonları döner (isim maskeli, not / şifre / e-posta yok)
 * ve randevu talebinin tüm kontrollerini sunucuda yapar.
 */

const rateLimited = () => Object.assign(
  new Error('Kısa sürede çok fazla istek gönderildi. Lütfen biraz sonra tekrar deneyin.'), { rateLimited: true }
);

const unwrap = ({ data, error }) => {
  if (/rate_limited/.test(error?.message) || data?.code === 'rate_limited') throw rateLimited();
  if (error) throw error;
  return data;
};

/** Aktif işletmeler (ana sayfa listesi). */
export async function fetchPublicClinics() {
  return unwrap(await supabase.rpc('public_list_clinics')) || [];
}

/** Slug ile işletme; bulunamazsa null. */
export async function fetchPublicClinic(slug) {
  if (!slug) return null;
  return unwrap(await supabase.rpc('public_get_clinic', { p_slug: String(slug).trim().toLowerCase() }));
}

/** İşletmenin aktif personeli ve hizmetleri. */
export async function loadClinicScope(clinic) {
  const empty = { staff: [], treatments: [], staffIds: [], treatmentIds: [] };
  if (!clinic?.id) return empty;
  const data = unwrap(await supabase.rpc('public_clinic_catalog', { p_clinic_id: clinic.id })) || {};
  const staff = data.staff || [];
  const treatments = data.treatments || [];
  return { staff, treatments, staffIds: staff.map((s) => s.id), treatmentIds: treatments.map((t) => t.id) };
}

/** Takvim doluluğu: kimin olduğu değil, yalnızca hangi slotların dolu olduğu. */
export async function loadBusySlots(clinic, sinceDate) {
  if (!clinic?.id) return { sessions: [], requests: [] };
  const data = unwrap(await supabase.rpc('public_busy_slots', { p_clinic_id: clinic.id, p_since: sinceDate })) || {};
  return { sessions: data.sessions || [], requests: data.requests || [] };
}

/** Telefonla kayıt sorgulama: { found, masked_name, total_sessions, sessions, requests } */
export async function lookupByPhone(clinic, phone) {
  if (!clinic?.id) return { found: false };
  return unwrap(await supabase.rpc('public_lookup_by_phone', { p_clinic_id: clinic.id, p_phone: phone })) || { found: false };
}

const BOOKING_ERRORS = {
  clinic_unavailable: 'İşletme şu anda online randevu kabul etmiyor.',
  invalid_phone: 'Lütfen geçerli bir telefon numarası giriniz.',
  invalid_name: 'Lütfen adınızı ve soyadınızı giriniz.',
  invalid_slot: 'Geçmiş ya da çok ileri bir tarih/saat için randevu talebi oluşturulamaz.',
  invalid_treatment: 'Seçilen hizmet bu işletmede bulunamadı.',
  invalid_staff: 'Seçilen kişi bu işletmede bulunamadı.',
  too_many_pending: 'Onay bekleyen 2 adet randevu talebiniz bulunmaktadır. Mevcut talepleriniz değerlendirilmeden yeni talep oluşturamazsınız.',
  duplicate_slot: 'Bu tarih ve saat için zaten onay bekleyen bir randevu talebiniz bulunmaktadır.',
  slot_taken: 'Bu saat, seçtiğiniz hizmetin süresi için uygun değil. Lütfen başka bir saat seçin.',
  client_busy: 'Bu saatte zaten bir randevunuz var.'
};

/** Randevu talebi oluşturur; kurallara uymazsa açıklayıcı bir Error fırlatır. */
export async function createBookingRequest(clinic, { fullName, phone, treatmentId, therapistId, date, time, notes, complaint }) {
  const data = unwrap(await supabase.rpc('public_create_booking_request', {
    p_clinic_id: clinic.id,
    p_full_name: fullName,
    p_phone: phone,
    p_treatment_id: treatmentId || null,
    p_therapist_id: therapistId || null,
    p_date: date,
    p_time: time,
    p_notes: notes || null,
    p_complaint: complaint || null
  }));
  if (!data?.ok) throw new Error(BOOKING_ERRORS[data?.code] || 'Randevu talebi oluşturulamadı. Lütfen tekrar deneyin.');
  return data;
}

/** Yerel saate göre YYYY-MM-DD (toISOString UTC+3'te günü kaydırır). */
export function localDateString(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
