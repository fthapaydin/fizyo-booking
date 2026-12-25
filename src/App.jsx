import { useState, useEffect } from 'react';
import { fetchPublicClinic } from './lib/clinicScope';
import Home from './pages/Home';
import Calendar from './pages/Calendar';
import Success from './pages/Success';
import NotFound from './pages/NotFound';
import OfflineBanner from './components/OfflineBanner';
import { Loader2 } from 'lucide-react';
import './index.css';

export default function App() {
  const [page, setPage] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (params.get('page') === '404' || path === '404') {
      return '404';
    }
    if (params.get('page') === 'home' || params.get('view') === 'home') {
      return 'home';
    }
    return 'calendar';
  });
  const [bookingInfo, setBookingInfo] = useState(null);
  const [clinic, setClinic] = useState(null);
  const [loadingClinic, setLoadingClinic] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    // 'klinik': panelin eskiden paylaştığı bağlantılar
    const clinicSlug = params.get('clinic') || params.get('klinik') || (path && !['home', 'index.html', 'calendar'].includes(path) ? path : null);

    const fetchInitialClinic = async () => {
      setLoadingClinic(true);
      try {
        if (!clinicSlug) return; // Bağlantısız gelen ziyaretçi işletme listesini görür
        const data = await fetchPublicClinic(clinicSlug);
        // Bulunamayan bağlantı başka bir işletmeye yönlendirilmez
        if (data) setClinic(data);
        else setPage('404');
      } catch (err) {
        console.error('İşletme bilgisi yüklenemedi:', err);
        setPage('error');
      } finally {
        setLoadingClinic(false);
      }
    };

    fetchInitialClinic();
  }, []);

  const handleSelectClinic = (selected) => {
    setClinic(selected);
    setPage('calendar');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSuccess = (info) => {
    setBookingInfo(info);
    setPage('success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    setBookingInfo(null);
    setPage('calendar');
  };

  if (loadingClinic) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="text-emerald-600 animate-spin" />
          <p className="text-[13px] text-gray-500 font-medium">Yükleniyor…</p>
        </div>
      </div>
    );
  }

  if (page === 'error') {
    return (
      <>
        <OfflineBanner />
        <NotFound
          title="Şu an bağlanamadık"
          text="İnternetinizi kontrol edip yeniden deneyin."
          action="Yeniden dene"
          onGoHome={() => window.location.reload()}
        />
      </>
    );
  }

  if (page === '404') {
    return (
      <>
        <OfflineBanner />
        <NotFound onGoHome={() => setPage('home')} />
      </>
    );
  }

  if (page === 'success') {
    return (
      <>
        <OfflineBanner />
        <Success bookingInfo={bookingInfo} clinic={clinic} onBack={handleBack} />
      </>
    );
  }

  if (page === 'calendar' && clinic) {
    return (
      <>
        <OfflineBanner />
        <Calendar
          clinic={clinic}
          onSuccess={handleSuccess}
          onBack={() => setPage('home')}
        />
      </>
    );
  }

  return (
    <>
      <OfflineBanner />
      <Home onSelectClinic={handleSelectClinic} />
    </>
  );
}
