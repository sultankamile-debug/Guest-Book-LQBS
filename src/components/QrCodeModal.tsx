import React, { useEffect, useId, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { jsPDF } from 'jspdf';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Printer,
  QrCode,
  X,
} from 'lucide-react';
import type { PublicConfig } from '../types.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

interface QrCodePosterPanelProps {
  config: PublicConfig | null;
  onOpenForm?: () => void;
  compact?: boolean;
}

export const QrCodePosterPanel: React.FC<QrCodePosterPanelProps> = ({
  config,
  onOpenForm,
  compact = false,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const settings = config?.settings;
  const schoolName = settings?.schoolName ?? "SMP IT Lampung Qur'anic Boarding School";
  const tagline = settings?.tagline ?? 'Pelayanan Ramah, Administrasi Mudah, Data Tertata.';
  const targetUrl =
    settings?.qrTargetUrl && settings.qrTargetUrl.trim()
      ? settings.qrTargetUrl.trim()
      : `${window.location.origin}/?view=form`;

  useEffect(() => {
    QRCode.toDataURL(targetUrl, {
      width: 600,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0B3F30', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [targetUrl]);

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'QR-Buku-Tamu-Digital-LQBS.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadPdf = () => {
    if (!qrDataUrl) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFillColor(11, 63, 48);
    doc.rect(0, 0, 210, 42, 'F');
    doc.setTextColor(232, 207, 138);
    doc.setFontSize(12);
    doc.text(schoolName, 105, 18, { align: 'center' });
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.text('BUKU TAMU DIGITAL', 105, 31, { align: 'center' });

    doc.setTextColor(22, 35, 31);
    doc.setFontSize(13);
    doc.text('Scan QR Code ini menggunakan kamera HP Anda', 105, 62, { align: 'center' });
    doc.setFontSize(11);
    doc.setTextColor(82, 97, 92);
    doc.text('Formulir buku tamu akan langsung terbuka secara otomatis', 105, 70, {
      align: 'center',
    });

    doc.setDrawColor(184, 138, 46);
    doc.setLineWidth(1);
    doc.roundedRect(50, 82, 110, 110, 4, 4, 'S');
    doc.addImage(qrDataUrl, 'PNG', 55, 87, 100, 100);

    doc.setFontSize(10);
    doc.setTextColor(11, 63, 48);
    doc.text(targetUrl, 105, 208, { align: 'center' });

    doc.setDrawColor(226, 231, 227);
    doc.line(30, 224, 180, 224);
    doc.setFontSize(11);
    doc.setTextColor(11, 63, 48);
    doc.text(`"${tagline}"`, 105, 238, { align: 'center' });
    doc.setFontSize(9.5);
    doc.setTextColor(82, 97, 92);
    doc.text(settings?.address ?? '', 105, 250, { align: 'center' });
    doc.text(`Telp: ${settings?.phone ?? ''}  |  Email: ${settings?.email ?? ''}`, 105, 258, {
      align: 'center',
    });

    doc.save('Poster-QR-Buku-Tamu-LQBS.pdf');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={compact ? '' : 'mx-auto max-w-xl'}>
      {/* Printable Poster Area */}
      <div className="print-reset overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white text-center">
        <div className="bg-[#0B3F30] px-6 py-7 text-white">
          <div className="mx-auto mb-3 flex justify-center">
            <SchoolLogo src={settings?.logoUrl} size="lg" className="border-[#B88A2E]/60" />
          </div>
          <p className="text-xs font-medium tracking-wide text-[#E8CF8A]">{schoolName}</p>
          <h3 className="mt-1 font-display text-2xl font-semibold">Buku Tamu Digital</h3>
        </div>

        <div className="p-6 sm:p-8">
          <p className="text-sm font-medium text-[#16231F]">
            Scan QR Code dengan kamera smartphone Anda untuk mengisi formulir kunjungan
          </p>
          <div className="mx-auto mt-5 inline-flex rounded-2xl border-2 border-[#B88A2E]/45 bg-white p-3">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code Buku Tamu Digital LQBS"
                className="h-52 w-52 sm:h-60 sm:w-60"
              />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-[#52615C]">
                Membuat QR Code...
              </div>
            )}
          </div>

          <p className="mt-4 break-all font-mono text-xs text-[#52615C]">{targetUrl}</p>
          <p className="mt-3 font-display text-sm italic text-[#0B3F30]">“{tagline}”</p>
        </div>
      </div>

      {/* Controls */}
      <div className="no-print mt-5 grid gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B3F30] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Unduh PNG</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0B3F30] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B3F30] hover:bg-[#E9F2EE] cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Unduh Poster PDF</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-4 py-2.5 text-sm font-medium text-[#16231F] hover:bg-[#F1F5F2] cursor-pointer"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Cetak Poster</span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-4 py-2.5 text-sm font-medium text-[#16231F] hover:bg-[#F1F5F2] cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
              <span>Tautan Disalin</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Salin Tautan</span>
            </>
          )}
        </button>
      </div>
      {onOpenForm && (
        <button
          type="button"
          onClick={onOpenForm}
          className="no-print mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5EFE0] px-4 py-2.5 text-sm font-semibold text-[#0B3F30] hover:bg-[#ECE3CB] cursor-pointer"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span>Buka Formulir Buku Tamu Langsung</span>
        </button>
      )}
    </div>
  );
};

interface QrCodeModalProps {
  mode: 'scan' | 'poster';
  config: PublicConfig | null;
  onClose: () => void;
  onOpenForm: () => void;
  onOpenReceiptToken: (token: string) => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  mode,
  config,
  onClose,
  onOpenForm,
  onOpenReceiptToken,
}) => {
  const [activeTab, setActiveTab] = useState<'scan' | 'poster'>(mode);
  const [scanError, setScanError] = useState('');
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = useId().replace(/:/g, '');

  const stopScanner = async () => {
    const inst = scannerRef.current;
    if (inst) {
      scannerRef.current = null;
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
    setScanning(false);
  };

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  useEffect(() => {
    if (activeTab !== 'scan') {
      void stopScanner();
      return;
    }

    let cancelled = false;
    setScanError('');

    const startCamera = async () => {
      try {
        const scanner = new Html5Qrcode(`qr-reader-${regionId}`);
        scannerRef.current = scanner;
        setScanning(true);
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (cancelled) return;
            void stopScanner();
            try {
              const parsed = new URL(decodedText);
              const receiptParam = parsed.searchParams.get('receipt');
              if (receiptParam) {
                onOpenReceiptToken(receiptParam);
                return;
              }
              if (
                parsed.searchParams.get('view') === 'form' ||
                parsed.origin === window.location.origin
              ) {
                onOpenForm();
                return;
              }
            } catch {
              // Not a full URL; treat as opening the guest form
            }
            onOpenForm();
          },
          () => {
            // Frame scan miss is normal
          },
        );
      } catch {
        if (!cancelled) {
          setScanning(false);
          setScanError(
            'Kamera tidak tersedia atau izin kamera belum diberikan. Anda tetap dapat langsung membuka formulir buku tamu di bawah ini.',
          );
        }
      }
    };

    const timeout = window.setTimeout(() => void startCamera(), 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      void stopScanner();
    };
  }, [activeTab, regionId, onOpenForm, onOpenReceiptToken]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Buku Tamu Digital"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E7E3] bg-[#FAFBF9] p-5 sm:p-6">
        <div className="no-print mb-4 flex items-center justify-between gap-4 border-b border-[#E2E7E3] pb-4">
          <div className="flex items-center gap-1 rounded-xl bg-[#E9F2EE] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'scan'
                  ? 'bg-white text-[#0B3F30] shadow-xs'
                  : 'text-[#52615C] hover:text-[#0B3F30]'
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scan QR Code</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('poster')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'poster'
                  ? 'bg-white text-[#0B3F30] shadow-xs'
                  : 'text-[#52615C] hover:text-[#0B3F30]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Poster Resepsionis</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopScanner();
              onClose();
            }}
            className="rounded-lg p-2 text-[#52615C] hover:bg-[#E2E7E3]/60 hover:text-[#16231F] cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {activeTab === 'scan' ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[#52615C]">
              Arahkan kamera perangkat ke QR Code Buku Tamu Digital di meja resepsionis atau
              gerbang masuk sekolah.
            </p>
            <div className="overflow-hidden rounded-2xl border border-[#E2E7E3] bg-[#0B3F30]/5">
              <div id={`qr-reader-${regionId}`} className="min-h-[260px] w-full" />
            </div>
            {scanning && (
              <p className="text-center text-xs text-[#0B3F30]">
                Kamera aktif — arahkan ke QR Code LQBS.
              </p>
            )}
            {scanError && (
              <div className="rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] p-3.5 text-sm text-[#92400E]">
                {scanError}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                void stopScanner();
                onOpenForm();
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B3F30] px-5 py-3 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
            >
              <span>Buka Formulir Buku Tamu</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <QrCodePosterPanel
            config={config}
            compact
            onOpenForm={() => {
              void stopScanner();
              onOpenForm();
            }}
          />
        )}
      </div>
    </div>
  );
};
