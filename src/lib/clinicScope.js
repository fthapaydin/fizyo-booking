import { supabase } from './supabase';

/**
 * Herkese açık rezervasyon sayfasında YALNIZCA seçili işletmenin verisini çekmek için yardımcılar.
 *
 * Canlı şemada clinic_id kolonu yalnızca `staff` tablosunda var. Diğer tablolar
 * işletmeye şu yollarla bağlanıyor (yönetim panelindeki tenantIsolation.js ile aynı mantık):
 *  - treatments: clinic.working_schedule.tenant_treatment_ids veya assigned_staff_ids (jsonb)
 *  - sessions / session_requests: therapist_id veya treatment_id üzerinden
 *
 * NOT: Bu bir veri sızıntısı azaltımıdır, güvenlik sınırı DEĞİLDİR. Gerçek koruma
 * her tabloya tenant_id + RLS eklendiğinde (Faz 1) sağlanacak.
 */

function getScheduleObj(clinic) {
  const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  return pick(clinic?.working_schedule) || pick(clinic?.working_days) || {};
}

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

export async function loadClinicScope(clinic) {
  const empty = { staff: [], treatments: [], staffIds: [], treatmentIds: [] };
  if (!clinic?.id) return empty;

  const { data: staffData, error: staffErr } = await supabase
    .from('staff')
    // password / email / allowed_tabs herkese açık sayfaya inmez
    .select('id, clinic_id, full_name, role, title, color, is_active, created_at')
    .eq('clinic_id', clinic.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (staffErr) throw staffErr;

  const staff = staffData || [];
  const staffIds = staff.map((s) => s.id).filter(isUuid);

  const ws = getScheduleObj(clinic);
  const tracked = (Array.isArray(ws.tenant_treatment_ids) ? ws.tenant_treatment_ids : []).filter(isUuid);

  const conds = [];
  if (tracked.length) conds.push(`id.in.(${tracked.join(',')})`);
  staffIds.forEach((sid) => conds.push(`assigned_staff_ids.cs.["${sid}"]`));

  let treatments = [];
  if (conds.length) {
    const { data, error } = await supabase
      .from('treatments')
      .select('*')
      .or(conds.join(','))
      .order('created_at', { ascending: true });
    if (error) throw error;
    treatments = data || [];
  }

  return { staff, treatments, staffIds, treatmentIds: treatments.map((t) => t.id).filter(isUuid) };
}

/** sessions / session_requests için PostgREST `or` filtresi; işletmeye bağ yoksa null. */
export function activityFilter({ staffIds = [], treatmentIds = [] }) {
  const conds = [];
  if (staffIds.length) conds.push(`therapist_id.in.(${staffIds.join(',')})`);
  if (treatmentIds.length) conds.push(`treatment_id.in.(${treatmentIds.join(',')})`);
  return conds.length ? conds.join(',') : null;
}

/** Yerel saate göre YYYY-MM-DD (toISOString UTC+3'te günü kaydırır). */
export function localDateString(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Herkese açık sayfada clinics tablosundan çekilecek kolonlar.
 * password, whatsapp_api_key, whatsapp_phone_id BİLEREK yok.
 * DİKKAT: working_days / working_schedule JSON'u hâlâ staff_meta (personel şifreleri) içerebilir;
 * bu ancak Faz 1'de (public view/RPC + RLS) tamamen kapanır.
 */
export const PUBLIC_CLINIC_COLUMNS =
  'id, name, slug, owner_name, phone, email, status, plan, city, district, address, logo_url, theme_color, work_start_time, work_end_time, working_days, working_schedule, created_at';
