import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import type {
  ApplicationSettings,
  GuestCategory,
  ReportSummary,
  VisitPurpose,
} from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { exportReportToExcel, exportReportToPdf } from '../lib/reportExports.ts';
import {
  formatDuration,
  formatJakartaTime,
  formatShortJakartaDate,
} from '../lib/formatters.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

interface AdminReportsViewProps {
  settings: ApplicationSettings | null;
  categories: GuestCategory[];
  purposes: VisitPurpose[];
}

type ReportMode = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export const AdminReportsView: React.FC<AdminReportsViewProps> = ({
  settings,
  categories,
  purposes,
}) => {
  const [mode, setMode] = useState<ReportMode>('monthly');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purposeId, setPurposeId] = useState('');
  const [personToMeet, setPersonToMeet] = useState('');
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ mode });
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      if (categoryId) qs.set('categoryId', categoryId);
      if (purposeId) qs.set('purposeId', purposeId);
      if (personToMeet.trim()) qs.set('personToMeet', personToMeet.trim());

      const resp = await authFetch(`/api/admin/reports?${qs.toString()}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal memuat laporan.');
      setReport(data as ReportSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat laporan.');
    } finally {
      setLoading(false);
    }
  }, [mode, dateFrom, dateTo, categoryId, purposeId, personToMeet]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const inputClass =
    'min-h-[40px] rounded-lg border border-[#CBD5CE] bg-white px-3 py-2 text-sm text-[#16231F]';

  const modeTabs: { id: ReportMode; label: string }[] = [
    { id: 'daily', label: 'Harian' },
    { id: 'weekly', label: 'Mingguan' },
    { id: 'monthly', label: 'Bulanan' },
    { id: 'yearly', label: 'Tahunan' },
    { id: 'custom', label: 'Rentang Tanggal' },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#0B3F30]">
            Laporan &amp; Rekapitulasi
          </h2>
          <p className="text-sm text-[#52615C]">
            Rekap kunjungan resmi dengan format cetak sekolah, export Excel, dan PDF.
          </p>
        </div>
        {report && settings && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportReportToExcel(report, settings)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0B3F30] px-4 py-2 text-xs font-semibold text-white hover:bg-[#135D47] cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => void exportReportToPdf(report, settings)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#0B3F30] bg-white px-4 py-2 text-xs font-semibold text-[#0B3F30] hover:bg-[#E9F2EE] cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#CBD5CE] bg-white px-4 py-2 text-xs font-medium text-[#16231F] hover:bg-[#F1F5F2] cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Cetak Langsung</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="no-print space-y-4 rounded-2xl border border-[#E2E7E3] bg-white p-4">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F1F5F2] p-1">
          {modeTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setMode(t.id);
                if (t.id !== 'custom') {
                  setDateFrom('');
                  setDateTo('');
                }
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === t.id
                  ? 'bg-white text-[#0B3F30] shadow-xs'
                  : 'text-[#52615C] hover:text-[#0B3F30]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setMode('custom');
              setDateFrom(e.target.value);
            }}
            aria-label="Dari tanggal"
            className={`${inputClass} font-mono text-xs`}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setMode('custom');
              setDateTo(e.target.value);
            }}
            aria-label="Sampai tanggal"
            className={`${inputClass} font-mono text-xs`}
          />
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={inputClass}
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={purposeId}
            onChange={(e) => setPurposeId(e.target.value)}
            className={inputClass}
          >
            <option value="">Semua Tujuan</option>
            {purposes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={personToMeet}
            onChange={(e) => setPersonToMeet(e.target.value)}
            placeholder="Orang yang ditemui..."
            className={inputClass}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Printable Report Sheet */}
      {loading ? (
        <div className="rounded-2xl border border-[#E2E7E3] bg-white p-10 text-center text-sm text-[#52615C]">
          Menyusun laporan kunjungan...
        </div>
      ) : report ? (
        <div className="print-reset space-y-6 rounded-2xl border border-[#E2E7E3] bg-white p-6 sm:p-8">
          {/* Formal School Letterhead */}
          <div className="flex items-center gap-4 border-b-2 border-[#0B3F30] pb-4">
            <SchoolLogo src={settings?.logoUrl} size="lg" />
            <div>
              <h3 className="font-display text-lg font-semibold uppercase text-[#0B3F30] sm:text-xl">
                {settings?.schoolName}
              </h3>
              <p className="text-xs text-[#52615C]">{settings?.address}</p>
              <p className="text-xs text-[#52615C]">
                Telp: {settings?.phone} · Email: {settings?.email}
              </p>
            </div>
          </div>

          <div className="text-center">
            <h4 className="text-base font-bold text-[#16231F]">
              LAPORAN REKAPITULASI KUNJUNGAN BUKU TAMU DIGITAL
            </h4>
            <p className="mt-1 text-sm text-[#52615C]">{report.periodLabel}</p>
          </div>

          {/* Summary Row */}
          <div className="grid grid-cols-2 gap-4 border-y border-[#E2E7E3] py-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#52615C]">Total Kunjungan</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0B3F30] tabular-nums">
                {report.totalVisits}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#52615C]">Total Tamu (Orang)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0B3F30] tabular-nums">
                {report.totalGuestsCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#52615C]">Selesai Berkunjung</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#16231F] tabular-nums">
                {report.completedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#52615C]">Rata-rata Durasi</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#16231F] tabular-nums">
                {formatDuration(report.avgDurationMinutes)}
              </p>
            </div>
          </div>

          {/* Breakdowns */}
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              { title: 'Berdasarkan Kategori', items: report.byCategory },
              { title: 'Berdasarkan Tujuan', items: report.byPurpose },
              { title: 'Berdasarkan Instansi', items: report.byInstitution.slice(0, 8) },
              { title: 'Berdasarkan Orang Ditemui', items: report.byPerson.slice(0, 8) },
            ].map((group) => (
              <div key={group.title}>
                <p className="mb-2 border-b border-[#E2E7E3] pb-1.5 text-xs font-semibold text-[#0B3F30]">
                  {group.title}
                </p>
                {group.items.length === 0 ? (
                  <p className="text-xs text-[#7D8C86]">-</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {group.items.map((item) => (
                      <li key={item.name} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#16231F]">{item.name}</span>
                        <span className="font-mono font-semibold text-[#0B3F30] tabular-nums">
                          {item.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {/* Full Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-[#0B3F30] bg-[#F5F8F6] font-semibold text-[#0B3F30]">
                  <th className="px-2 py-2.5 text-center">No</th>
                  <th className="px-2 py-2.5">No. Kunjungan</th>
                  <th className="px-2 py-2.5">Tanggal</th>
                  <th className="px-2 py-2.5">Masuk / Keluar</th>
                  <th className="px-2 py-2.5">Nama Tamu</th>
                  <th className="px-2 py-2.5">Instansi</th>
                  <th className="px-2 py-2.5">Kategori</th>
                  <th className="px-2 py-2.5">Tujuan</th>
                  <th className="px-2 py-2.5">Menemui</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E7E3]">
                {report.visits.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-[#52615C]">
                      Tidak ada data kunjungan pada periode ini.
                    </td>
                  </tr>
                ) : (
                  report.visits.map((v, idx) => (
                    <tr key={v.id}>
                      <td className="px-2 py-2 text-center font-mono tabular-nums">{idx + 1}</td>
                      <td className="px-2 py-2 font-mono font-medium text-[#0B3F30] tabular-nums">
                        {v.visitNumber}
                      </td>
                      <td className="px-2 py-2 tabular-nums">
                        {formatShortJakartaDate(v.visitDate)}
                      </td>
                      <td className="px-2 py-2 font-mono tabular-nums">
                        {formatJakartaTime(v.checkInTime).replace(' WIB', '')} /{' '}
                        {v.checkOutTime
                          ? formatJakartaTime(v.checkOutTime).replace(' WIB', '')
                          : '-'}
                      </td>
                      <td className="px-2 py-2 font-medium">{v.guestName}</td>
                      <td className="px-2 py-2 text-[#52615C]">{v.institution}</td>
                      <td className="px-2 py-2">{v.categoryName}</td>
                      <td className="px-2 py-2">{v.purposeName}</td>
                      <td className="px-2 py-2">{v.personToMeet}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Signature Block */}
          <div className="mt-10 grid grid-cols-2 gap-8 pt-6 text-center text-sm">
            <div>
              <p className="text-[#52615C]">Mengetahui,</p>
              <p className="font-medium text-[#16231F]">Kepala Sekolah</p>
              <div className="h-16" />
              <p className="inline-block border-b border-[#16231F] px-6 font-semibold text-[#16231F]">
                {settings?.principalName}
              </p>
            </div>
            <div>
              <p className="text-[#52615C]">
                Bandar Lampung, {formatShortJakartaDate(new Date().toISOString())}
              </p>
              <p className="font-medium text-[#16231F]">Petugas Resepsionis / TU</p>
              <div className="h-16" />
              <p className="inline-block border-b border-[#16231F] px-6 font-semibold text-[#16231F]">
                {settings?.receptionistName}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
