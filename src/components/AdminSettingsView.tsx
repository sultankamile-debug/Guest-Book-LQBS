import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  History,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ApplicationSettings,
  AuditLogItem,
  GuestCategory,
  SchoolDepartment,
  VisitPurpose,
} from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatJakartaTime, formatShortJakartaDate } from '../lib/formatters.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

interface AdminSettingsViewProps {
  onConfigUpdated: () => void;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  onConfigUpdated,
}) => {
  const [settings, setSettings] = useState<ApplicationSettings | null>(null);
  const [categories, setCategories] = useState<GuestCategory[]>([]);
  const [purposes, setPurposes] = useState<VisitPurpose[]>([]);
  const [departments, setDepartments] = useState<SchoolDepartment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [activeTab, setActiveTab] = useState<'general' | 'master' | 'audit'>('general');

  const [newCategory, setNewCategory] = useState('');
  const [newPurpose, setNewPurpose] = useState('');
  const [newDept, setNewDept] = useState({ name: '', headName: '', whatsappNumber: '' });

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [settingsRes, auditRes] = await Promise.all([
        authFetch('/api/admin/settings'),
        authFetch('/api/admin/audit-logs'),
      ]);
      const sData = await settingsRes.json();
      if (!settingsRes.ok) throw new Error(sData.error || 'Gagal memuat pengaturan.');
      setSettings(sData.settings);
      setCategories(sData.categories ?? []);
      setPurposes(sData.purposes ?? []);
      setDepartments(sData.departments ?? []);

      if (auditRes.ok) {
        const aData = await auditRes.json();
        setAuditLogs(aData.logs ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError('');
    try {
      const resp = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Gagal menyimpan pengaturan.');
      setSettings((prev) => ({ ...prev!, ...data.settings }));
      flash('Pengaturan sistem berhasil disimpan.');
      onConfigUpdated();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSettings({ ...settings, logoUrl: String(reader.result) });
    };
    reader.readAsDataURL(file);
  };

  const handleAddCategory = async () => {
    if (!newCategory.trim()) return;
    try {
      const resp = await authFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategory.trim() }),
      });
      if (!resp.ok) {
        const d = await resp.json();
        throw new Error(d.error || 'Gagal menambah kategori.');
      }
      setNewCategory('');
      await loadAll();
      onConfigUpdated();
      flash('Kategori tamu ditambahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kategori.');
    }
  };

  const handleAddPurpose = async () => {
    if (!newPurpose.trim()) return;
    try {
      const resp = await authFetch('/api/admin/purposes', {
        method: 'POST',
        body: JSON.stringify({ name: newPurpose.trim() }),
      });
      if (!resp.ok) {
        const d = await resp.json();
        throw new Error(d.error || 'Gagal menambah tujuan.');
      }
      setNewPurpose('');
      await loadAll();
      onConfigUpdated();
      flash('Tujuan kunjungan ditambahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah tujuan.');
    }
  };

  const handleAddDept = async () => {
    if (!newDept.name.trim()) return;
    try {
      const resp = await authFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify(newDept),
      });
      if (!resp.ok) {
        const d = await resp.json();
        throw new Error(d.error || 'Gagal menambah unit sekolah.');
      }
      setNewDept({ name: '', headName: '', whatsappNumber: '' });
      await loadAll();
      onConfigUpdated();
      flash('Bagian/unit sekolah ditambahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah unit.');
    }
  };

  const handleDeactivate = async (kind: 'categories' | 'purposes' | 'departments', id: number) => {
    try {
      await authFetch(`/api/admin/${kind}/${id}`, { method: 'DELETE' });
      await loadAll();
      onConfigUpdated();
      flash('Data dinonaktifkan.');
    } catch {
      setError('Gagal menonaktifkan data.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const resp = await authFetch('/api/admin/backup');
      if (!resp.ok) throw new Error('Gagal mengunduh backup.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lqbs-guestbook-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash('Backup database JSON berhasil diunduh.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh backup.');
    }
  };

  const inputClass =
    'mt-1 block w-full min-h-[42px] rounded-lg border border-[#CBD5CE] bg-white px-3 py-2 text-sm text-[#16231F] focus:border-[#0B3F30] focus:outline-none';

  const previewNumber = settings
    ? `${settings.visitNumberPrefix}${settings.visitNumberSeparator}${new Date().getFullYear()}${settings.visitNumberSeparator}${'1'.padStart(
        Math.min(Math.max(settings.visitNumberPadding || 4, 3), 6),
        '0',
      )}`
    : 'LQBS/BT/2026/0001';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#0B3F30]">
            Pengaturan Sistem
          </h2>
          <p className="text-sm text-[#52615C]">
            Kelola identitas sekolah, format nomor kunjungan, notifikasi, master data, dan backup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDownloadBackup()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#0B3F30] bg-white px-4 py-2 text-xs font-semibold text-[#0B3F30] hover:bg-[#E9F2EE] cursor-pointer whitespace-nowrap"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Unduh Backup JSON</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl bg-[#F1F5F2] p-1 w-fit">
        {[
          { id: 'general' as const, label: 'Identitas & Format' },
          { id: 'master' as const, label: 'Master Data' },
          { id: 'audit' as const, label: 'Audit Log' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === t.id
                ? 'bg-white text-[#0B3F30] shadow-xs'
                : 'text-[#52615C] hover:text-[#0B3F30]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#0B3F30]/25 bg-[#E9F2EE] px-4 py-3 text-sm font-medium text-[#0B3F30]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {activeTab === 'general' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-6 rounded-2xl border border-[#E2E7E3] bg-white p-6"
        >
          <div className="flex flex-wrap items-center gap-4 border-b border-[#E2E7E3] pb-5">
            <SchoolLogo src={settings.logoUrl} size="lg" />
            <div>
              <p className="text-sm font-semibold text-[#16231F]">Logo Sekolah</p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5CE] px-3 py-1.5 text-xs font-medium text-[#16231F] hover:bg-[#F1F5F2]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ganti Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#52615C]">
              Nama Sekolah
              <input
                type="text"
                value={settings.schoolName}
                onChange={(e) => setSettings({ ...settings, schoolName: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Tagline
              <input
                type="text"
                value={settings.tagline}
                onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C] sm:col-span-2">
              Alamat Sekolah
              <input
                type="text"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Telepon Sekolah
              <input
                type="text"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Nomor WhatsApp Sekolah
              <input
                type="text"
                value={settings.whatsapp}
                onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Email Sekolah
              <input
                type="email"
                value={settings.email}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Jam Operasional
              <input
                type="text"
                value={settings.operatingHours}
                onChange={(e) => setSettings({ ...settings, operatingHours: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Nama Kepala Sekolah (untuk tanda tangan laporan)
              <input
                type="text"
                value={settings.principalName}
                onChange={(e) => setSettings({ ...settings, principalName: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Nama Petugas Resepsionis / TU
              <input
                type="text"
                value={settings.receptionistName}
                onChange={(e) => setSettings({ ...settings, receptionistName: e.target.value })}
                className={inputClass}
              />
            </label>
          </div>

          {/* Visit Number Format */}
          <div className="border-t border-[#E2E7E3] pt-5">
            <p className="text-sm font-semibold text-[#0B3F30]">Format Nomor Kunjungan Otomatis</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-4">
              <label className="block text-xs font-medium text-[#52615C] sm:col-span-2">
                Prefix Nomor
                <input
                  type="text"
                  value={settings.visitNumberPrefix}
                  onChange={(e) =>
                    setSettings({ ...settings, visitNumberPrefix: e.target.value })
                  }
                  className={`${inputClass} font-mono`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Pemisah
                <input
                  type="text"
                  maxLength={2}
                  value={settings.visitNumberSeparator}
                  onChange={(e) =>
                    setSettings({ ...settings, visitNumberSeparator: e.target.value })
                  }
                  className={`${inputClass} font-mono`}
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Digit Urut
                <input
                  type="number"
                  min={3}
                  max={6}
                  value={settings.visitNumberPadding}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      visitNumberPadding: Number(e.target.value) || 4,
                    })
                  }
                  className={`${inputClass} font-mono`}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-[#52615C]">
              Pratinjau nomor berikutnya:{' '}
              <span className="font-mono font-semibold text-[#0B3F30]">{previewNumber}</span>
            </p>
          </div>

          {/* Messages & QR URL */}
          <div className="grid gap-4 border-t border-[#E2E7E3] pt-5">
            <label className="block text-xs font-medium text-[#52615C]">
              Kalimat Sambutan Halaman Utama
              <textarea
                rows={2}
                value={settings.welcomeMessage}
                onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              Template Ucapan Terima Kasih (Bukti Kunjungan)
              <textarea
                rows={2}
                value={settings.thankYouMessage}
                onChange={(e) => setSettings({ ...settings, thankYouMessage: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="block text-xs font-medium text-[#52615C]">
              URL Tujuan QR Code Kustom (kosongkan untuk otomatis ke halaman formulir)
              <input
                type="url"
                value={settings.qrTargetUrl}
                onChange={(e) => setSettings({ ...settings, qrTargetUrl: e.target.value })}
                placeholder="https://..."
                className={`${inputClass} font-mono text-xs`}
              />
            </label>
          </div>

          {/* Feature Toggles */}
          <div className="grid gap-4 border-t border-[#E2E7E3] pt-5 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E7E3] p-4">
              <input
                type="checkbox"
                checked={settings.enableGuestPhoto}
                onChange={(e) =>
                  setSettings({ ...settings, enableGuestPhoto: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[#0B3F30]"
              />
              <div>
                <p className="text-sm font-semibold text-[#16231F]">
                  Aktifkan Foto Tamu Opsional
                </p>
                <p className="text-xs text-[#52615C]">
                  Tamu dapat melampirkan foto selfie/wajah saat mengisi buku tamu.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E7E3] p-4">
              <input
                type="checkbox"
                checked={settings.enableWhatsappNotif}
                onChange={(e) =>
                  setSettings({ ...settings, enableWhatsappNotif: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[#0B3F30]"
              />
              <div>
                <p className="text-sm font-semibold text-[#16231F]">
                  Notifikasi WhatsApp Resmi
                </p>
                <p className="text-xs text-[#52615C]">
                  {settings.whatsappEnvConfigured
                    ? 'Layanan WhatsApp API server siap digunakan.'
                    : 'Atur WHATSAPP_API_URL dan WHATSAPP_API_TOKEN di environment server untuk mengaktifkan pengiriman otomatis.'}
                </p>
              </div>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0B3F30] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </form>
      )}

      {activeTab === 'master' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Categories */}
          <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
                Kategori Tamu
              </h3>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Tambah kategori..."
                className="min-h-[38px] flex-1 rounded-lg border border-[#CBD5CE] px-3 text-sm"
              />
              <button
                type="button"
                onClick={() => void handleAddCategory()}
                className="rounded-lg bg-[#0B3F30] px-3 text-white hover:bg-[#135D47] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 divide-y divide-[#E2E7E3] text-sm">
              {categories
                .filter((c) => c.isActive)
                .map((c) => (
                  <li key={c.id} className="flex items-center justify-between py-2">
                    <span className="text-[#16231F]">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeactivate('categories', c.id)}
                      className="rounded p-1 text-[#7D8C86] hover:text-[#B91C1C] cursor-pointer"
                      title="Nonaktifkan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          {/* Purposes */}
          <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
            <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
              Tujuan Kunjungan
            </h3>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newPurpose}
                onChange={(e) => setNewPurpose(e.target.value)}
                placeholder="Tambah tujuan..."
                className="min-h-[38px] flex-1 rounded-lg border border-[#CBD5CE] px-3 text-sm"
              />
              <button
                type="button"
                onClick={() => void handleAddPurpose()}
                className="rounded-lg bg-[#0B3F30] px-3 text-white hover:bg-[#135D47] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 divide-y divide-[#E2E7E3] text-sm">
              {purposes
                .filter((p) => p.isActive)
                .map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2">
                    <span className="text-[#16231F]">{p.name}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeactivate('purposes', p.id)}
                      className="rounded p-1 text-[#7D8C86] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          {/* Departments */}
          <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
            <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
              Bagian / Unit Sekolah
            </h3>
            <div className="mt-3 space-y-2">
              <input
                type="text"
                value={newDept.name}
                onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                placeholder="Nama bagian/unit..."
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5CE] px-3 text-sm"
              />
              <input
                type="text"
                value={newDept.whatsappNumber}
                onChange={(e) => setNewDept({ ...newDept, whatsappNumber: e.target.value })}
                placeholder="WhatsApp unit (628xxx)"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5CE] px-3 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => void handleAddDept()}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B3F30] text-xs font-semibold text-white hover:bg-[#135D47] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Unit</span>
              </button>
            </div>
            <ul className="mt-4 divide-y divide-[#E2E7E3] text-sm">
              {departments
                .filter((d) => d.isActive)
                .map((d) => (
                  <li key={d.id} className="flex items-center justify-between py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#16231F]">{d.name}</p>
                      {d.whatsappNumber && (
                        <p className="font-mono text-[11px] text-[#52615C]">
                          {d.whatsappNumber}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeactivate('departments', d.id)}
                      className="rounded p-1 text-[#7D8C86] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white">
          <div className="flex items-center gap-2 border-b border-[#E2E7E3] px-5 py-4">
            <History className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
              Riwayat Aktivitas &amp; Audit Log
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E7E3] bg-[#F5F8F6] font-semibold text-[#52615C]">
                  <th className="px-4 py-2.5">Waktu</th>
                  <th className="px-4 py-2.5">Pengguna</th>
                  <th className="px-4 py-2.5">Aksi</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E7E3]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#52615C]">
                      Belum ada aktivitas tercatat.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-[#52615C] whitespace-nowrap">
                        {formatShortJakartaDate(log.createdAt)} · {formatJakartaTime(log.createdAt).replace(' WIB', '')}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#16231F]">{log.userEmail}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#0B3F30]">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 text-[#52615C]">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
