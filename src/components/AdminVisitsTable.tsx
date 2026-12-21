import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AdminVisitRow,
  AppRole,
  GuestCategory,
  VisitPurpose,
} from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDuration,
  formatJakartaTime,
  formatShortJakartaDate,
} from '../lib/formatters.ts';

interface AdminVisitsTableProps {
  role: AppRole;
  categories: GuestCategory[];
  purposes: VisitPurpose[];
  onDataChanged: () => void;
}

export const AdminVisitsTable: React.FC<AdminVisitsTableProps> = ({
  role,
  categories,
  purposes,
  onDataChanged,
}) => {
  const [visits, setVisits] = useState<AdminVisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purposeId, setPurposeId] = useState('');
  const [status, setStatus] = useState('');
  const [personFilter, setPersonFilter] = useState('');

  // Modals
  const [detailRow, setDetailRow] = useState<AdminVisitRow | null>(null);
  const [editRow, setEditRow] = useState<AdminVisitRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminVisitRow | null>(null);
  const [saving, setSaving] = useState(false);

  const canModify = role === 'SUPER_ADMIN' || role === 'ADMIN_TU';

  const loadVisits = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      if (categoryId) qs.set('categoryId', categoryId);
      if (purposeId) qs.set('purposeId', purposeId);
      if (status) qs.set('status', status);
      if (personFilter.trim()) qs.set('personToMeet', personFilter.trim());

      const resp = await authFetch(`/api/admin/visits?${qs.toString()}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal memuat data.');
      setVisits(data.visits ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data kunjungan.');
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo, categoryId, purposeId, status, personFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadVisits(), 220);
    return () => window.clearTimeout(timer);
  }, [loadVisits]);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleCheckOut = async (row: AdminVisitRow) => {
    setSaving(true);
    setError('');
    try {
      const resp = await authFetch(`/api/admin/visits/${row.id}/checkout`, {
        method: 'POST',
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal check-out.');
      showNotice(`Tamu ${row.guestName} (${row.visitNumber}) telah Check-Out.`);
      await loadVisits();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal check-out.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setError('');
    try {
      const resp = await authFetch(`/api/admin/visits/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal menghapus data.');
      showNotice(`Data kunjungan ${deleteTarget.visitNumber} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadVisits();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    setSaving(true);
    setError('');
    try {
      const resp = await authFetch(`/api/admin/visits/${editRow.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          guestName: editRow.guestName,
          whatsapp: editRow.whatsapp,
          institution: editRow.institution,
          address: editRow.address,
          email: editRow.email,
          categoryId: editRow.categoryId,
          purposeId: editRow.purposeId,
          personToMeet: editRow.personToMeet,
          departmentName: editRow.departmentName,
          notes: editRow.notes,
          partySize: editRow.partySize,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal menyimpan perubahan.');
      showNotice(`Perubahan pada ${editRow.visitNumber} berhasil disimpan.`);
      setEditRow(null);
      await loadVisits();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setCategoryId('');
    setPurposeId('');
    setStatus('');
    setPersonFilter('');
  };

  const inputClass =
    'min-h-[40px] rounded-lg border border-[#CBD5CE] bg-white px-3 py-2 text-sm text-[#16231F] focus:border-[#0B3F30] focus:outline-none';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#0B3F30]">
            Manajemen Data Buku Tamu
          </h2>
          <p className="text-sm text-[#52615C]">
            Cari, filter, pantau status kunjungan, dan lakukan check-out tamu sekolah.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadVisits()}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#CBD5CE] bg-white px-4 py-2 text-sm font-medium text-[#16231F] hover:bg-[#F1F5F2] cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-[#0B3F30]/25 bg-[#E9F2EE] px-4 py-3 text-sm font-medium text-[#0B3F30]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#E2E7E3] bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D8C86]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor WhatsApp, instansi, atau no. kunjungan..."
              className={`${inputClass} w-full pl-9`}
            />
          </div>
          <input
            type="text"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            placeholder="Filter orang yang ditemui..."
            className={inputClass}
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={inputClass}
          >
            <option value="">Semua Status</option>
            <option value="SEDANG BERKUNJUNG">SEDANG BERKUNJUNG</option>
            <option value="SELESAI BERKUNJUNG">SELESAI BERKUNJUNG</option>
          </select>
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
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Tanggal mulai"
            className={`${inputClass} font-mono text-xs`}
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Tanggal akhir"
              className={`${inputClass} flex-1 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-[#CBD5CE] px-3 text-xs font-medium text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* 11-Column Data Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E7E3] bg-[#F5F8F6] text-xs font-semibold text-[#52615C]">
                <th className="px-3 py-3 text-center">No</th>
                <th className="px-3 py-3">Nomor Kunjungan</th>
                <th className="px-3 py-3">Tanggal</th>
                <th className="px-3 py-3">Jam Masuk</th>
                <th className="px-3 py-3">Nama Tamu</th>
                <th className="px-3 py-3">Instansi</th>
                <th className="px-3 py-3">Kategori Tamu</th>
                <th className="px-3 py-3">Tujuan Kunjungan</th>
                <th className="px-3 py-3">Orang Ditemui</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Aksi / Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7E3]">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[#52615C]">
                    Memuat data kunjungan...
                  </td>
                </tr>
              ) : visits.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[#52615C]">
                    Belum ada data kunjungan yang sesuai filter.
                  </td>
                </tr>
              ) : (
                visits.map((row, idx) => (
                  <tr key={row.id} className="transition-colors hover:bg-[#FAFBF9]">
                    <td className="px-3 py-3 text-center font-mono text-xs text-[#52615C] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-semibold text-[#0B3F30] tabular-nums whitespace-nowrap">
                      {row.visitNumber}
                    </td>
                    <td className="px-3 py-3 text-xs text-[#16231F] tabular-nums whitespace-nowrap">
                      {formatShortJakartaDate(row.visitDate)}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-[#16231F] tabular-nums whitespace-nowrap">
                      {formatJakartaTime(row.checkInTime).replace(' WIB', '')}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-[#16231F]">{row.guestName}</p>
                      <p className="font-mono text-xs text-[#52615C]">{row.whatsapp}</p>
                    </td>
                    <td className="px-3 py-3 text-xs text-[#52615C]">{row.institution}</td>
                    <td className="px-3 py-3 text-xs text-[#16231F]">{row.categoryName}</td>
                    <td className="px-3 py-3 text-xs text-[#16231F]">{row.purposeName}</td>
                    <td className="px-3 py-3 text-xs text-[#16231F]">{row.personToMeet}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          row.status === 'SEDANG BERKUNJUNG'
                            ? 'text-[#B45309]'
                            : 'text-[#0B3F30]'
                        }`}
                      >
                        {row.status === 'SEDANG BERKUNJUNG'
                          ? 'Sedang Berkunjung'
                          : 'Selesai'}
                      </span>
                      {row.checkOutTime && (
                        <p className="font-mono text-[11px] text-[#52615C] tabular-nums">
                          Keluar {formatJakartaTime(row.checkOutTime).replace(' WIB', '')}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canModify && row.status === 'SEDANG BERKUNJUNG' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleCheckOut(row)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B3F30] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#135D47] cursor-pointer"
                            title="Check-Out tamu"
                          >
                            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Check-Out</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="rounded-lg p-1.5 text-[#52615C] hover:bg-[#E9F2EE] hover:text-[#0B3F30] cursor-pointer"
                          title="Lihat detail"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditRow({ ...row })}
                              className="rounded-lg p-1.5 text-[#52615C] hover:bg-[#F5EFE0] hover:text-[#8A661F] cursor-pointer"
                              title="Edit data"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              className="rounded-lg p-1.5 text-[#52615C] hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
                              title="Hapus data"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#E2E7E3] bg-[#FAFBF9] px-4 py-2.5 text-xs text-[#52615C]">
          <span>Total ditampilkan: {visits.length} kunjungan</span>
        </div>
      </div>

      {/* Detail Modal */}
      {detailRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E7E3] bg-white p-6">
            <div className="flex items-start justify-between border-b border-[#E2E7E3] pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#B88A2E]">
                  {detailRow.visitNumber}
                </p>
                <h3 className="mt-1 font-display text-xl font-semibold text-[#0B3F30]">
                  Detail Kunjungan Tamu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg p-1.5 text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailRow.photoDataUrl && (
              <div className="mt-4 flex justify-center">
                <img
                  src={detailRow.photoDataUrl}
                  alt={`Foto ${detailRow.guestName}`}
                  className="h-36 w-36 rounded-xl border border-[#E2E7E3] object-cover"
                />
              </div>
            )}

            <dl className="mt-4 divide-y divide-[#E2E7E3] text-sm">
              {[
                ['Nama Lengkap', detailRow.guestName],
                ['Jenis Kelamin', detailRow.gender],
                ['Nomor WhatsApp', detailRow.whatsapp],
                ['Email', detailRow.email || '-'],
                ['Instansi', detailRow.institution],
                ['Alamat', detailRow.address],
                ['Kategori Tamu', detailRow.categoryName],
                ['Tujuan Kunjungan', detailRow.purposeName],
                ['Menemui', detailRow.personToMeet],
                ['Bagian / Unit', detailRow.departmentName || '-'],
                ['Jumlah Orang', `${detailRow.partySize} orang`],
                ['Keperluan', detailRow.notes || '-'],
                ['Jam Masuk', formatJakartaTime(detailRow.checkInTime)],
                ['Jam Keluar', detailRow.checkOutTime ? formatJakartaTime(detailRow.checkOutTime) : 'Belum check-out'],
                ['Lama Kunjungan', formatDuration(detailRow.durationMinutes)],
                ['Status', detailRow.status],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-2 py-2.5">
                  <dt className="text-[#52615C]">{k}</dt>
                  <dd className="col-span-2 font-medium text-[#16231F]">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 flex justify-end gap-2">
              {canModify && detailRow.status === 'SEDANG BERKUNJUNG' && (
                <button
                  type="button"
                  onClick={() => {
                    void handleCheckOut(detailRow);
                    setDetailRow(null);
                  }}
                  className="rounded-xl bg-[#0B3F30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
                >
                  Check-Out Sekarang
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-xl border border-[#CBD5CE] px-4 py-2 text-sm font-medium text-[#16231F] hover:bg-[#F1F5F2] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/60 p-4">
          <form
            onSubmit={handleEditSave}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E7E3] bg-white p-6"
          >
            <div className="flex items-center justify-between border-b border-[#E2E7E3] pb-3">
              <h3 className="font-display text-xl font-semibold text-[#0B3F30]">
                Edit {editRow.visitNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="rounded-lg p-1.5 text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#52615C] sm:col-span-2">
                Nama Tamu
                <input
                  type="text"
                  required
                  value={editRow.guestName}
                  onChange={(e) => setEditRow({ ...editRow, guestName: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                WhatsApp
                <input
                  type="text"
                  required
                  value={editRow.whatsapp}
                  onChange={(e) => setEditRow({ ...editRow, whatsapp: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Instansi
                <input
                  type="text"
                  value={editRow.institution}
                  onChange={(e) => setEditRow({ ...editRow, institution: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Kategori
                <select
                  value={editRow.categoryId}
                  onChange={(e) => setEditRow({ ...editRow, categoryId: Number(e.target.value) })}
                  className={`${inputClass} mt-1 w-full`}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Tujuan
                <select
                  value={editRow.purposeId}
                  onChange={(e) => setEditRow({ ...editRow, purposeId: Number(e.target.value) })}
                  className={`${inputClass} mt-1 w-full`}
                >
                  {purposes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Orang Ditemui
                <input
                  type="text"
                  value={editRow.personToMeet}
                  onChange={(e) => setEditRow({ ...editRow, personToMeet: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Jumlah Orang
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editRow.partySize}
                  onChange={(e) => setEditRow({ ...editRow, partySize: Number(e.target.value) || 1 })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C] sm:col-span-2">
                Keperluan / Catatan
                <textarea
                  rows={2}
                  value={editRow.notes}
                  onChange={(e) => setEditRow({ ...editRow, notes: e.target.value })}
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="rounded-xl border border-[#CBD5CE] px-4 py-2 text-sm font-medium text-[#16231F] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0B3F30] px-5 py-2 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E7E3] bg-white p-6">
            <h3 className="font-display text-lg font-semibold text-[#16231F]">
              Hapus Data Kunjungan?
            </h3>
            <p className="mt-2 text-sm text-[#52615C]">
              Data <span className="font-mono font-semibold text-[#0B3F30]">{deleteTarget.visitNumber}</span>{' '}
              atas nama <strong>{deleteTarget.guestName}</strong> akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[#CBD5CE] px-4 py-2 text-sm font-medium text-[#16231F] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteConfirm()}
                className="rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
              >
                {saving ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
