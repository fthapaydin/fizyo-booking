import { freeStaff, slotRange, treatmentDuration } from './conflictUtils';
import { dayKeyOf, fitsWorkingHours, getClinicSchedule } from './scheduleUtils';
import { getTreatmentAssignedStaff } from './rbacUtils';

/** Hizmeti verebilen personel (hizmete kişi atanmamışsa hepsi). */
export function eligibleStaff(treatment, staff, clinic) {
  const providers = staff.filter((s) => s.role === 'therapist' || s.role === 'admin');
  const assignedIds = getTreatmentAssignedStaff(treatment, clinic);
  const matched = assignedIds.length > 0 ? staff.filter((s) => assignedIds.includes(s.id)) : [];
  return matched.length > 0 ? matched : providers;
}

/**
 * Hizmet, seçilen saatte baştan sona sığıyor mu; kimler boş?
 * busyRows: yakın günlerin randevuları (gerekirse bekleyen talepler de).
 */
export function availableStaff({ date, time, treatment, staff, clinic, busyRows, treatments }) {
  const range = slotRange({ session_date: date, session_time: time, treatment_id: treatment?.id }, treatments);
  // Kişisi belli olmayan kayıtları doğru saymak için herkes birlikte değerlendirilir, sonra hizmete göre süzülür
  const providerIds = staff.filter((s) => s.role === 'therapist' || s.role === 'admin').map((s) => s.id);
  const eligible = eligibleStaff(treatment, staff, clinic);
  const allIds = [...new Set([...providerIds, ...eligible.map((s) => s.id)])];
  const free = freeStaff(range, allIds, busyRows, treatments);
  return eligible.filter((s) => free.includes(s.id));
}

/** Personel tanımlı olmayan işletme tek kişilik sayılır. */
export function treatmentFits(params) {
  if (params.staff.length === 0) {
    const range = slotRange({ session_date: params.date, session_time: params.time, treatment_id: params.treatment?.id }, params.treatments);
    return freeStaff(range, ['tek'], params.busyRows, params.treatments).length > 0;
  }
  const free = availableStaff(params);
  return params.therapistId ? free.some((s) => s.id === params.therapistId) : free.length > 0;
}

/** Hizmet çalışma saatlerine sığıyor mu? (kapanışı ve molayı aşmaz) */
export function withinSchedule({ date, time, treatment, clinic, treatments, schedule = getClinicSchedule(clinic) }) {
  return fitsWorkingHours(dayKeyOf(date), time, treatmentDuration(treatment?.id, treatments), schedule);
}

/** Bir güne ve komşularına ait kayıtlar (gece yarısını aşan randevular için komşular da gerekir). */
export function rowsNear(rows, date) {
  const day = Date.parse(`${date}T00:00:00Z`);
  return rows.filter((r) => Math.abs(Date.parse(`${r.session_date || r.requested_date}T00:00:00Z`) - day) <= 86400000);
}
