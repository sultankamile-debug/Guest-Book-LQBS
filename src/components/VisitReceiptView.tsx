import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { CheckCircle2, Download, Home, PlusCircle, Printer } from 'lucide-react';
import type { VisitReceipt } from '../types.ts';
import { formatJakartaTime, formatShortJakartaDate } from '../lib/formatters.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

interface VisitReceiptViewProps {
  receipt: VisitReceipt;
  onNewVisit: () => void;
  onGoHome: () => void;
}

export const VisitReceiptView: React.FC<VisitReceiptViewProps> = ({
  receipt,
  onNewVisit,
  onGoHome,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const url = `${window.location.origin}/?receipt=${encodeURIComponent(receipt.receiptToken)}`;
    QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: '#0B3F30', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [receipt.receiptToken]);

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    doc.setFillColor(11, 63, 48);
    doc.rect(0, 0, 148, 28, 'F');
    doc.setTextColor(232, 207, 138);
    doc.setFontSize(9);
    doc.text(receipt.schoolName, 74, 11, { align: 'center' });
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text('BUKTI KUNJUNGAN TAMU DIGITAL', 74, 19, { align: 'center' });

    doc.setTextColor(22, 35, 31);
    doc.setFontSize(10);
    doc.text('Nomor Kunjungan:', 74, 39, { align: 'center' });
    doc.setFontSize(16);
    doc.setTextColor(11, 63, 48);
    doc.text(receipt.visitNumber, 74, 47, { align: 'center' });

    doc.setDrawColor(184, 138, 46);
    doc.line(18, 53, 130, 53);

    const rows: [string, string][] = [
      ['Nama Tamu', receipt.guestName],
      ['Instansi', receipt.institution || '-'],
      ['Kategori', receipt.categoryName],
      ['Tanggal', formatShortJakartaDate(receipt.visitDate)],
      ['Jam Kedatangan', formatJakartaTime(receipt.checkInTime)],
      ['Tujuan Kunjungan', receipt.purposeName],
      ['Menemui', receipt.personToMeet],
      ['Bagian / Unit', receipt.departmentName || '-'],
      ['Jumlah Tamu', `${receipt.partySize} orang`],
      ['Status', receipt.status],
    ];

    let y = 63;
    doc.setFontSize(9.5);
    for (const [label, value] of rows) {
      doc.setTextColor(82, 97, 92);
      doc.text(label, 18, y);
      doc.setTextColor(22, 35, 31);
      const wrapped = doc.splitTextToSize(`: ${value}`, 76);
      doc.text(wrapped, 56, y);
      y += Math.max(7, wrapped.length * 5.2);
    }

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 56, y + 4, 36, 36);
      y += 44;
    }

    doc.setFontSize(8);
    doc.setTextColor(82, 97, 92);
    doc.text('Terima kasih telah berkunjung ke ' + receipt.schoolName, 74, Math.min(y + 6, 198), {
      align: 'center',
    });
    doc.save(`Bukti-Kunjungan-${receipt.visitNumber.replace(/[^\w-]/g, '-')}.pdf`);
  };

  return (
    <div className="min-h-screen bg-[#FAFBF9] py-8 sm:py-12">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <div className="print-reset overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white">
          {/* Header Banner */}
          <div className="bg-[#0B3F30] px-6 py-8 text-center text-white">
            <div className="mx-auto mb-4 flex justify-center">
              <CheckCircle2 className="h-12 w-12 text-[#E8CF8A]" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-semibold tracking-wide sm:text-2xl">
              TERIMA KASIH TELAH MENGISI BUKU TAMU DIGITAL LQBS.
            </h1>
            <p className="mt-2 text-sm text-white/80">{receipt.schoolName}</p>
          </div>

          <div className="p-6 sm:p-8">
            {/* Visit Number Spotlight */}
            <div className="rounded-xl border border-[#B88A2E]/40 bg-[#F5EFE0]/55 px-5 py-4 text-center">
              <p className="text-xs font-medium text-[#6B5118]">Nomor Kunjungan Resmi</p>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-[#0B3F30] tabular-nums sm:text-3xl">
                {receipt.visitNumber}
              </p>
              <p className="mt-1 text-xs font-medium text-[#0B3F30]">{receipt.status}</p>
            </div>

            {/* Key Receipt Details */}
            <dl className="mt-6 divide-y divide-[#E2E7E3] text-sm">
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Nama Tamu</dt>
                <dd className="col-span-2 font-semibold text-[#16231F]">{receipt.guestName}</dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Instansi</dt>
                <dd className="col-span-2 text-[#16231F]">{receipt.institution || '-'}</dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Tanggal Kunjungan</dt>
                <dd className="col-span-2 font-medium text-[#16231F] tabular-nums">
                  {formatShortJakartaDate(receipt.visitDate)}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Jam Kedatangan</dt>
                <dd className="col-span-2 font-mono font-medium text-[#16231F] tabular-nums">
                  {formatJakartaTime(receipt.checkInTime)}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Kategori Tamu</dt>
                <dd className="col-span-2 text-[#16231F]">{receipt.categoryName}</dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Tujuan Kunjungan</dt>
                <dd className="col-span-2 font-medium text-[#16231F]">{receipt.purposeName}</dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Menemui</dt>
                <dd className="col-span-2 text-[#16231F]">
                  {receipt.personToMeet}
                  {receipt.departmentName ? ` (${receipt.departmentName})` : ''}
                </dd>
              </div>
              <div className="grid grid-cols-3 gap-3 py-3">
                <dt className="text-[#52615C]">Jumlah Orang</dt>
                <dd className="col-span-2 text-[#16231F] tabular-nums">{receipt.partySize} orang</dd>
              </div>
            </dl>

            {/* QR Receipt Verification */}
            <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-[#E2E7E3] pt-6 sm:flex-row">
              <div className="flex items-center gap-3 text-xs text-[#52615C]">
                <SchoolLogo src={receipt.schoolLogoUrl} size="sm" />
                <div className="max-w-xs leading-relaxed">
                  <p className="font-medium text-[#16231F]">Tunjukkan kepada petugas</p>
                  <p>{receipt.thankYouMessage}</p>
                </div>
              </div>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Bukti Kunjungan ${receipt.visitNumber}`}
                  className="h-24 w-24 shrink-0 rounded-lg border border-[#E2E7E3] bg-white p-1"
                />
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="no-print mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0B3F30] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#135D47] cursor-pointer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak Bukti Kunjungan</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#0B3F30] bg-white px-5 py-3 text-sm font-semibold text-[#0B3F30] transition-colors hover:bg-[#E9F2EE] cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Bukti (PDF)</span>
          </button>
          <button
            type="button"
            onClick={onNewVisit}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-5 py-3 text-sm font-medium text-[#16231F] transition-colors hover:bg-[#F1F5F2] cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Isi Buku Tamu Baru</span>
          </button>
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-5 py-3 text-sm font-medium text-[#16231F] transition-colors hover:bg-[#F1F5F2] cursor-pointer"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke Halaman Utama</span>
          </button>
        </div>
      </div>
    </div>
  );
};
