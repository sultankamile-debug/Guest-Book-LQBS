import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ApplicationSettings, ReportSummary } from '../types.ts';
import { formatDuration, formatJakartaTime, formatShortJakartaDate } from './formatters.ts';

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  try {
    const resp = await fetch(src);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function exportReportToExcel(report: ReportSummary, settings: ApplicationSettings) {
  const rows = report.visits.map((v, idx) => ({
    No: idx + 1,
    'Nomor Kunjungan': v.visitNumber,
    Tanggal: formatShortJakartaDate(v.visitDate),
    'Jam Masuk': formatJakartaTime(v.checkInTime),
    'Jam Keluar': v.checkOutTime ? formatJakartaTime(v.checkOutTime) : '-',
    Durasi: formatDuration(v.durationMinutes),
    'Nama Tamu': v.guestName,
    'Jenis Kelamin': v.gender,
    'No. WhatsApp': v.whatsapp,
    Instansi: v.institution,
    Kategori: v.categoryName,
    'Tujuan Kunjungan': v.purposeName,
    'Orang Ditemui': v.personToMeet,
    'Bagian/Unit': v.departmentName || '-',
    'Jumlah Orang': v.partySize,
    Status: v.status,
    Keterangan: v.notes || '-',
  }));

  const summaryRows = [
    ['LAPORAN BUKU TAMU DIGITAL'],
    [settings.schoolName],
    [report.periodLabel],
    [],
    ['Total Kunjungan', report.totalVisits],
    ['Total Jumlah Tamu (Orang)', report.totalGuestsCount],
    ['Sedang Berkunjung', report.activeCount],
    ['Selesai Berkunjung', report.completedCount],
    ['Rata-rata Durasi', formatDuration(report.avgDurationMinutes)],
    [],
    ['Rekap Berdasarkan Kategori'],
    ...report.byCategory.map((c) => [c.name, c.count]),
    [],
    ['Rekap Berdasarkan Tujuan'],
    ...report.byPurpose.map((p) => [p.name, p.count]),
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(rows);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Kunjungan');

  const safePeriod = report.periodLabel.replace(/[^\w-]+/g, '-').slice(0, 40);
  XLSX.writeFile(wb, `Laporan-Buku-Tamu-LQBS-${safePeriod}.xlsx`);
}

export async function exportReportToPdf(report: ReportSummary, settings: ApplicationSettings) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoData = await loadImageAsDataUrl(settings.logoUrl);

  // School Letterhead
  if (logoData) {
    try {
      doc.addImage(logoData, 'JPEG', 14, 10, 18, 18);
    } catch {
      // Skip logo if unsupported encoding
    }
  }

  doc.setTextColor(11, 63, 48);
  doc.setFontSize(14);
  doc.text(settings.schoolName.toUpperCase(), 37, 16);
  doc.setFontSize(9);
  doc.setTextColor(82, 97, 92);
  doc.text(settings.address, 37, 21);
  doc.text(`Telp: ${settings.phone}  |  Email: ${settings.email}`, 37, 26);

  doc.setDrawColor(11, 63, 48);
  doc.setLineWidth(0.7);
  doc.line(14, 31, 283, 31);
  doc.setDrawColor(184, 138, 46);
  doc.setLineWidth(0.3);
  doc.line(14, 32.5, 283, 32.5);

  doc.setTextColor(22, 35, 31);
  doc.setFontSize(12);
  doc.text('REKAPITULASI KUNJUNGAN BUKU TAMU DIGITAL', 148.5, 40, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(82, 97, 92);
  doc.text(
    `${report.periodLabel}   •   Total: ${report.totalVisits} Kunjungan (${report.totalGuestsCount} Orang)`,
    148.5,
    46,
    { align: 'center' },
  );

  const tableBody = report.visits.map((v, idx) => [
    String(idx + 1),
    v.visitNumber,
    formatShortJakartaDate(v.visitDate),
    formatJakartaTime(v.checkInTime).replace(' WIB', ''),
    v.checkOutTime ? formatJakartaTime(v.checkOutTime).replace(' WIB', '') : '-',
    v.guestName,
    v.institution || '-',
    v.categoryName,
    v.purposeName,
    v.personToMeet,
    v.status,
  ]);

  autoTable(doc, {
    startY: 51,
    head: [
      [
        'No',
        'No. Kunjungan',
        'Tanggal',
        'Masuk',
        'Keluar',
        'Nama Tamu',
        'Instansi',
        'Kategori',
        'Tujuan',
        'Menemui',
        'Status',
      ],
    ],
    body: tableBody.length > 0 ? tableBody : [['-', '-', '-', '-', '-', 'Belum ada data kunjungan pada periode ini.', '', '', '', '', '']],
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [22, 35, 31] },
    headStyles: { fillColor: [11, 63, 48], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 249, 247] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120) + 12;
  const sigY = finalY > 165 ? (doc.addPage(), 25) : finalY;

  doc.setFontSize(9);
  doc.setTextColor(22, 35, 31);
  doc.text('Mengetahui,', 48, sigY, { align: 'center' });
  doc.text('Kepala Sekolah', 48, sigY + 5, { align: 'center' });
  doc.text(settings.principalName, 48, sigY + 26, { align: 'center' });
  doc.line(22, sigY + 27.5, 74, sigY + 27.5);

  const printedDate = formatShortJakartaDate(new Date().toISOString());
  doc.text(`Bandar Lampung, ${printedDate}`, 240, sigY, { align: 'center' });
  doc.text('Petugas Resepsionis / TU', 240, sigY + 5, { align: 'center' });
  doc.text(settings.receptionistName, 240, sigY + 26, { align: 'center' });
  doc.line(214, sigY + 27.5, 266, sigY + 27.5);

  const safePeriod = report.periodLabel.replace(/[^\w-]+/g, '-').slice(0, 40);
  doc.save(`Laporan-Buku-Tamu-LQBS-${safePeriod}.pdf`);
}
