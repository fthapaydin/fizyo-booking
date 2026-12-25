/** Hizmeti veren kişiler. Boş liste: herkes verebilir. */
export function getTreatmentAssignedStaff(treatment) {
  return Array.isArray(treatment?.assigned_staff_ids) ? treatment.assigned_staff_ids : [];
}
