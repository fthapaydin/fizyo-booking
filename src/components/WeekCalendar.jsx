import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { rowsNear, treatmentFits, withinSchedule } from '../lib/availability';
import { getClinicSchedule, getTimeSlots } from '../lib/scheduleUtils';


function getWeekDays(startDate) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    days.push(d);
  }
  return days;
}

function getMondayOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDateStr(d) {
  const local = new Date(d.getTime() - (d.getTimezoneOffset() * 60000));
  return local.toISOString().split('T')[0];
}

const DAY_NAMES = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const MONTHS = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

export default function WeekCalendar({ sessions = [], sessionRequests = [], treatments = [], staff = [], therapistId = '', onSlotClick, clinic }) {
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));

  const clinicSchedule = useMemo(() => getClinicSchedule(clinic), [clinic]);
  const hours = useMemo(() => getTimeSlots(clinicSchedule), [clinicSchedule]);
  const days = getWeekDays(weekStart);
  const today = toDateStr(new Date());

  const prevWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 7);
    setWeekStart(d);
  };

  const nextWeek = () => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 7);
    setWeekStart(d);
  };

  const goToday = () => setWeekStart(getMondayOfWeek(new Date()));

  // Onaylanan talep zaten randevuya dönüşür; takvimi yalnızca randevular ve bekleyen talepler kaplar
  const pending = sessionRequests.filter((r) => r.status === 'bekliyor');

  // Her günün kayıtları bir kez süzülür; saat hücreleri bunu kullanır
  const busyByDate = Object.fromEntries(days.map((day) => {
    const date = toDateStr(day);
    const booked = rowsNear(sessions, date);
    return [date, { booked, all: [...booked, ...rowsNear(pending, date)] }];
  }));

  // Saat, en az bir hizmet baştan sona sığıyorsa boştur
  const getSlotStatus = (date, time) => {
    const candidates = (treatments.length > 0 ? treatments : [null])
      .filter((treatment) => withinSchedule({ date, time, treatment, treatments, schedule: clinicSchedule }));
    if (candidates.length === 0) return 'closed'; // kapalı, mola ya da kapanışa sığmıyor
    if (isPast(date, time)) return 'past';
    const fitsAny = (busyRows) => candidates.some((treatment) => (
      treatmentFits({ date, time, treatment, staff, clinic, busyRows, treatments, therapistId })
    ));
    if (!fitsAny(busyByDate[date].booked)) return 'booked';
    if (!fitsAny(busyByDate[date].all)) return 'pending';
    return 'free';
  };

  const isPast = (date, time) => {
    const now = new Date();
    const slotDt = new Date(`${date}T${time}:00`);
    return slotDt <= now;
  };

  const weekEnd = days[6];
  const title = weekStart.getMonth() === weekEnd.getMonth()
    ? `${MONTHS[weekStart.getMonth()]} ${weekStart.getFullYear()}`
    : `${MONTHS[weekStart.getMonth()]} – ${MONTHS[weekEnd.getMonth()]} ${weekEnd.getFullYear()}`;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-gray-200">
        <div>
          <h3 className="text-[18px] font-semibold text-gray-900">{title}</h3>
          <p className="text-[13px] text-gray-500 mt-0.5">Uygun bir saate dokunun, bilgilerinizi bırakın.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToday}
            className="h-9 px-3 rounded-lg border border-gray-200 hover:bg-gray-50 text-[13px] font-medium text-gray-700 transition-colors cursor-pointer"
          >
            Bu hafta
          </button>
          <div className="flex items-center rounded-lg border border-gray-200">
            <button type="button" onClick={prevWeek} aria-label="Önceki hafta" className="w-9 h-9 rounded-l-lg hover:bg-gray-50 text-gray-600 flex items-center justify-center cursor-pointer">
              <ChevronLeft size={17} />
            </button>
            <span className="w-px h-5 bg-gray-200" />
            <button type="button" onClick={nextWeek} aria-label="Sonraki hafta" className="w-9 h-9 rounded-r-lg hover:bg-gray-50 text-gray-600 flex items-center justify-center cursor-pointer">
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 py-2.5 border-b border-gray-100 text-[12px] text-gray-500">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm border border-emerald-500 bg-emerald-50" />Boş</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-200" />Talep var</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-gray-200" />Dolu</span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-gray-200">
            <div />
            {days.map((day, i) => {
              const isToday = toDateStr(day) === today;
              return (
                <div key={i} className="py-3 text-center border-l border-gray-100">
                  <span className={`block text-[12px] ${isToday ? 'text-emerald-700 font-medium' : 'text-gray-500'}`}>{DAY_NAMES[i]}</span>
                  <span className={`mt-1 mx-auto w-8 h-8 flex items-center justify-center rounded-full text-[15px] font-medium ${isToday ? 'bg-emerald-700 text-white' : 'text-gray-800'}`}>
                    {day.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          <div>
            {hours.map((hour) => (
              <div key={hour} className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-gray-100 last:border-0">
                <div className="flex items-center justify-center text-[12px] text-gray-400 tabular-nums">{hour}</div>

                {days.map((day, i) => {
                  const dateStr = toDateStr(day);
                  const status = getSlotStatus(dateStr, hour);
                  const base = 'h-11 border-l border-gray-100 p-1';

                  if (status === 'free') {
                    return (
                      <div key={i} className={base}>
                        <button
                          type="button"
                          onClick={() => onSlotClick({ date: dateStr, time: hour })}
                          aria-label={`${day.getDate()} ${MONTHS[day.getMonth()]} ${DAY_NAMES[i]} saat ${hour} boş, randevu iste`}
                          className="w-full h-full rounded-md border border-emerald-500/70 bg-emerald-50 text-emerald-800 text-[12px] font-medium tabular-nums hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors cursor-pointer"
                        >
                          {hour}
                        </button>
                      </div>
                    );
                  }
                  if (status === 'pending') {
                    return (
                      <div key={i} className={base}>
                        <div className="w-full h-full rounded-md bg-amber-50 border border-amber-200 flex items-center justify-center text-[11px] text-amber-700">Talep var</div>
                      </div>
                    );
                  }
                  if (status === 'booked') {
                    return (
                      <div key={i} className={base}>
                        <div className="w-full h-full rounded-md bg-gray-100 flex items-center justify-center text-[11px] text-gray-400">Dolu</div>
                      </div>
                    );
                  }
                  // geçmiş, mola veya kapalı: boş bırak
                  return <div key={i} className={`${base} bg-gray-50/70`} aria-hidden="true" />;
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
