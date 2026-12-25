import { getClinicSectorConfig, getMarketingSectorKey, SECTOR_PRESETS } from '../lib/sectorUtils';

const LOCATION_LABELS = { evde: 'Evde', uzaktan: 'Uzaktan / online' };

export default function Success({ bookingInfo, clinic, onBack }) {
  const sector = clinic ? getClinicSectorConfig(clinic) : (SECTOR_PRESETS[getMarketingSectorKey()] || SECTOR_PRESETS.genel);

  const date = bookingInfo?.slot?.date
    ? new Date(`${bookingInfo.slot.date}T00:00:00`).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
    : null;

  const rows = [
    [sector.businessSingular, clinic?.name],
    ['Gün', date],
    ['Saat', bookingInfo?.slot?.time],
    ['Yer', LOCATION_LABELS[bookingInfo?.location_type]],
    ['Ad soyad', bookingInfo?.full_name],
    ['Telefon', bookingInfo?.phone]
  ].filter(([, value]) => value);

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-gray-900">Talebiniz iletildi</h1>
        <p className="mt-2 text-sm text-gray-600">
          Randevunuz henüz kesinleşmedi. {clinic?.name || 'İşletme'} onayladığında sizinle iletişime geçecek.
        </p>

        <dl className="mt-6 border-t border-gray-100 divide-y divide-gray-100 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="py-3 flex justify-between gap-6">
              <dt className="text-gray-500 shrink-0">{label}</dt>
              <dd className="text-gray-900 font-medium text-right">{value}</dd>
            </div>
          ))}
        </dl>

        <button type="button" onClick={onBack} className="mt-6 w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer">
          Tamam
        </button>
        {clinic?.phone && (
          <p className="mt-4 text-center text-[13px] text-gray-500">
            Değişiklik için <a href={`tel:${clinic.phone}`} className="text-emerald-700 hover:underline">{clinic.phone}</a> numarasını arayabilirsiniz.
          </p>
        )}
      </div>
    </main>
  );
}
