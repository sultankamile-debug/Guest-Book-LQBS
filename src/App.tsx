import { useCallback, useEffect, useState } from 'react';
import type { PublicConfig, VisitReceipt } from './types.ts';
import { apiUrl } from './lib/api.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { GuestBookForm } from './components/GuestBookForm.tsx';
import { VisitReceiptView } from './components/VisitReceiptView.tsx';
import { QrCodeModal } from './components/QrCodeModal.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

type AppView = 'home' | 'form' | 'receipt' | 'admin';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [receipt, setReceipt] = useState<VisitReceipt | null>(null);
  const [qrModalMode, setQrModalMode] = useState<'scan' | 'poster' | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState('');

  const fetchPublicConfig = useCallback(async () => {
    try {
      const resp = await fetch(apiUrl('/api/public/config'));
      if (resp.ok) {
        const data = (await resp.json()) as PublicConfig;
        setConfig(data);
      }
    } catch {
      // Keep default copy if offline momentarily
    }
  }, []);

  const loadReceiptByToken = useCallback(async (token: string) => {
    setReceiptLoading(true);
    setReceiptError('');
    try {
      const resp = await fetch(apiUrl(`/api/public/visits/receipt/${encodeURIComponent(token)}`));
      const data = await resp.json();
      if (!resp.ok) {
        setReceiptError(data.error || 'Bukti kunjungan tidak ditemukan.');
        setView('home');
        return;
      }
      setReceipt(data.receipt as VisitReceipt);
      setView('receipt');
    } catch {
      setReceiptError('Gagal memuat bukti kunjungan.');
      setView('home');
    } finally {
      setReceiptLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicConfig();
    const params = new URLSearchParams(window.location.search);
    const receiptParam = params.get('receipt');
    const viewParam = params.get('view');
    const pathName = window.location.pathname.replace(/\/+$/, '').toLowerCase();

    if (receiptParam) {
      void loadReceiptByToken(receiptParam);
    } else if (viewParam === 'form' || pathName === '/form' || pathName === '/buku-tamu') {
      setView('form');
    } else if (
      viewParam === 'admin' ||
      pathName === '/admin' ||
      pathName === '/panel-admin' ||
      pathName === '/login'
    ) {
      setView('admin');
    }
  }, [fetchPublicConfig, loadReceiptByToken]);

  const navigate = (nextView: AppView) => {
    setReceiptError('');
    setView(nextView);
    const url = new URL(window.location.href);
    url.searchParams.delete('receipt');
    if (nextView === 'home') {
      url.searchParams.delete('view');
    } else if (nextView === 'form' || nextView === 'admin') {
      url.searchParams.set('view', nextView);
    }
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFormSuccess = (createdReceipt: VisitReceipt) => {
    setReceipt(createdReceipt);
    setView('receipt');
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    url.searchParams.set('receipt', createdReceipt.receiptToken);
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (view === 'admin') {
    return (
      <AdminDashboard
        config={config}
        onExitAdmin={() => navigate('home')}
        onConfigUpdated={() => void fetchPublicConfig()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E2E7E3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-semibold tracking-tight text-[#0B3F30] whitespace-nowrap shrink-0 cursor-pointer"
          >
            LQBS Digital
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-[#52615C] md:flex">
            <button
              type="button"
              onClick={() => navigate('home')}
              className={`transition-colors hover:text-[#0B3F30] whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'home' ? 'text-[#0B3F30] underline underline-offset-4' : ''
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => navigate('form')}
              className={`transition-colors hover:text-[#0B3F30] whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'form' ? 'text-[#0B3F30] underline underline-offset-4' : ''
              }`}
            >
              Isi Buku Tamu
            </button>
            <button
              type="button"
              onClick={() => setQrModalMode('scan')}
              className="transition-colors hover:text-[#0B3F30] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Scan QR
            </button>
            <button
              type="button"
              onClick={() => setQrModalMode('poster')}
              className="transition-colors hover:text-[#0B3F30] whitespace-nowrap shrink-0 cursor-pointer"
            >
              QR Resepsionis
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="rounded-lg bg-[#0B3F30] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D47] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Panel Admin
            </button>
          </div>
        </div>
      </header>

      {receiptError && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
            {receiptError}
          </div>
        </div>
      )}

      {receiptLoading ? (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#52615C]">
          Memuat bukti kunjungan...
        </div>
      ) : view === 'home' ? (
        <LandingPage
          config={config}
          onStartForm={() => navigate('form')}
          onOpenScanner={() => setQrModalMode('scan')}
          onOpenPoster={() => setQrModalMode('poster')}
        />
      ) : view === 'form' ? (
        <GuestBookForm
          config={config}
          onBack={() => navigate('home')}
          onSuccess={handleFormSuccess}
        />
      ) : receipt ? (
        <VisitReceiptView
          receipt={receipt}
          onNewVisit={() => navigate('form')}
          onGoHome={() => navigate('home')}
        />
      ) : null}

      {qrModalMode && (
        <QrCodeModal
          mode={qrModalMode}
          config={config}
          onClose={() => setQrModalMode(null)}
          onOpenForm={() => {
            setQrModalMode(null);
            navigate('form');
          }}
          onOpenReceiptToken={(token) => {
            setQrModalMode(null);
            void loadReceiptByToken(token);
          }}
        />
      )}
    </div>
  );
}
