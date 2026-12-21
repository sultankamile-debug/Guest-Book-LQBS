import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PublicConfig, VisitReceipt } from '../types.ts';
import { apiUrl } from '../lib/api.ts';
import { SchoolLogo } from './SchoolLogo.tsx';

interface GuestBookFormProps {
  config: PublicConfig | null;
  onBack: () => void;
  onSuccess: (receipt: VisitReceipt) => void;
}

interface FormState {
  fullName: string;
  gender: 'Laki-laki' | 'Perempuan' | '';
  whatsapp: string;
  institution: string;
  address: string;
  email: string;
  categoryId: string;
  purposeId: string;
  departmentId: string;
  personToMeet: string;
  notes: string;
  partySize: string;
  photoDataUrl: string;
}

const INITIAL_STATE: FormState = {
  fullName: '',
  gender: '',
  whatsapp: '',
  institution: '',
  address: '',
  email: '',
  categoryId: '',
  purposeId: '',
  departmentId: '',
  personToMeet: '',
  notes: '',
  partySize: '1',
  photoDataUrl: '',
};

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 640;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses foto.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

export const GuestBookForm: React.FC<GuestBookFormProps> = ({
  config,
  onBack,
  onSuccess,
}) => {
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const categories = config?.categories ?? [];
  const purposes = config?.purposes ?? [];
  const departments = config?.departments ?? [];
  const enableGuestPhoto = config?.settings.enableGuestPhoto ?? true;
  const schoolName = config?.settings.schoolName ?? "SMP IT Lampung Qur'anic Boarding School";

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      update('photoDataUrl', dataUrl);
    } catch {
      setError('Foto gagal diproses. Silakan coba foto lain.');
    }
    e.target.value = '';
  };

  const handleReset = () => {
    setForm(INITIAL_STATE);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim()) {
      setError('Mohon isi Nama Lengkap Anda.');
      return;
    }
    if (!form.gender) {
      setError('Mohon pilih Jenis Kelamin.');
      return;
    }
    if (form.whatsapp.replace(/\D/g, '').length < 8) {
      setError('Mohon isi Nomor WhatsApp yang aktif (minimal 8 digit).');
      return;
    }
    if (!form.address.trim()) {
      setError('Mohon isi Alamat tempat tinggal atau instansi.');
      return;
    }
    if (!form.categoryId) {
      setError('Mohon pilih Kategori Tamu.');
      return;
    }
    if (!form.purposeId) {
      setError('Mohon pilih Tujuan Kunjungan.');
      return;
    }
    if (!form.personToMeet.trim()) {
      setError('Mohon isi Nama Orang yang Ingin Ditemui.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedDept = departments.find((d) => String(d.id) === form.departmentId);
      const res = await fetch(apiUrl('/api/public/visits'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          gender: form.gender,
          whatsapp: form.whatsapp.trim(),
          institution: form.institution.trim() || 'Pribadi / Umum',
          address: form.address.trim(),
          email: form.email.trim(),
          categoryId: Number(form.categoryId),
          purposeId: Number(form.purposeId),
          departmentId: form.departmentId ? Number(form.departmentId) : null,
          departmentName: selectedDept?.name ?? '',
          personToMeet: form.personToMeet.trim(),
          notes: form.notes.trim(),
          partySize: Number(form.partySize) || 1,
          photoDataUrl: enableGuestPhoto ? form.photoDataUrl : '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Gagal menyimpan data kunjungan. Silakan coba lagi.');
        return;
      }
      onSuccess(data.receipt as VisitReceipt);
    } catch {
      setError('Koneksi ke server terputus. Periksa jaringan Anda dan coba kembali.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'mt-1.5 block w-full min-h-[48px] rounded-xl border border-[#CBD5CE] bg-white px-4 py-3 text-base text-[#16231F] placeholder:text-[#7D8C86] transition-colors focus:border-[#0B3F30] focus:outline-none focus:ring-2 focus:ring-[#0B3F30]/15';

  return (
    <div className="min-h-screen bg-[#FAFBF9] py-8 sm:py-12">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {/* Header Card */}
        <div className="mb-8 flex flex-col gap-4 border-b border-[#E2E7E3] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <SchoolLogo src={config?.settings.logoUrl} size="md" />
            <div>
              <p className="text-xs font-medium text-[#B88A2E]">{schoolName}</p>
              <h1 className="font-display text-2xl font-semibold text-[#0B3F30] sm:text-3xl">
                Formulir Buku Tamu Digital
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-4 py-2 text-sm font-medium text-[#16231F] transition-colors hover:bg-[#F1F5F2] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali</span>
          </button>
        </div>

        <p className="mb-6 text-sm leading-relaxed text-[#52615C] sm:text-base">
          Silakan lengkapi data di bawah ini dengan jelas. Kolom bertanda bintang (<span className="text-[#B91C1C]">*</span>) wajib diisi.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8" noValidate>
          {/* Section A: Identitas Tamu */}
          <fieldset className="rounded-2xl border border-[#E2E7E3] bg-white p-5 sm:p-7">
            <legend className="px-1 font-display text-lg font-semibold text-[#0B3F30] sm:text-xl">
              A. Identitas Tamu
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="fullName" className="block text-sm font-medium text-[#16231F]">
                  1. Nama Lengkap <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => update('fullName', e.target.value)}
                  placeholder="Contoh: H. Budi Santoso"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <span className="block text-sm font-medium text-[#16231F]">
                  2. Jenis Kelamin <span className="text-[#B91C1C]">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  {(['Laki-laki', 'Perempuan'] as const).map((g) => {
                    const active = form.gender === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => update('gender', g)}
                        className={`min-h-[48px] rounded-xl border px-4 py-3 text-base font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0B3F30] bg-[#0B3F30] text-white'
                            : 'border-[#CBD5CE] bg-white text-[#16231F] hover:bg-[#F3F7F4]'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="whatsapp" className="block text-sm font-medium text-[#16231F]">
                  3. Nomor WhatsApp <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="whatsapp"
                  type="tel"
                  inputMode="tel"
                  required
                  value={form.whatsapp}
                  onChange={(e) => update('whatsapp', e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="institution" className="block text-sm font-medium text-[#16231F]">
                  4. Asal Instansi / Organisasi
                </label>
                <input
                  id="institution"
                  type="text"
                  value={form.institution}
                  onChange={(e) => update('institution', e.target.value)}
                  placeholder="Contoh: Wali Santri / Dinas Pendidikan"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="address" className="block text-sm font-medium text-[#16231F]">
                  5. Alamat <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  id="address"
                  rows={2}
                  required
                  value={form.address}
                  onChange={(e) => update('address', e.target.value)}
                  placeholder="Masukkan alamat lengkap tempat tinggal atau kantor"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="email" className="block text-sm font-medium text-[#16231F]">
                  6. Email <span className="text-xs font-normal text-[#52615C]">(opsional)</span>
                </label>
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  placeholder="nama@email.com"
                  className={inputClass}
                />
              </div>
            </div>
          </fieldset>

          {/* Section B & C: Kategori & Tujuan */}
          <fieldset className="rounded-2xl border border-[#E2E7E3] bg-white p-5 sm:p-7">
            <legend className="px-1 font-display text-lg font-semibold text-[#0B3F30] sm:text-xl">
              B. Kategori Tamu &amp; C. Tujuan Kunjungan
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="categoryId" className="block text-sm font-medium text-[#16231F]">
                  Kategori Tamu <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="categoryId"
                  required
                  value={form.categoryId}
                  onChange={(e) => update('categoryId', e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Pilih kategori tamu --</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="purposeId" className="block text-sm font-medium text-[#16231F]">
                  Tujuan Kunjungan <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="purposeId"
                  required
                  value={form.purposeId}
                  onChange={(e) => update('purposeId', e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Pilih tujuan kunjungan --</option>
                  {purposes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>

          {/* Section D: Detail Kunjungan */}
          <fieldset className="rounded-2xl border border-[#E2E7E3] bg-white p-5 sm:p-7">
            <legend className="px-1 font-display text-lg font-semibold text-[#0B3F30] sm:text-xl">
              D. Detail Kunjungan
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="personToMeet" className="block text-sm font-medium text-[#16231F]">
                  1. Nama Orang yang Ingin Ditemui <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="personToMeet"
                  type="text"
                  required
                  value={form.personToMeet}
                  onChange={(e) => update('personToMeet', e.target.value)}
                  placeholder="Contoh: Ust. Ahmad Fauzi / Wali Kelas VII"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="departmentId" className="block text-sm font-medium text-[#16231F]">
                  2. Bagian / Unit yang Dituju
                </label>
                <select
                  id="departmentId"
                  value={form.departmentId}
                  onChange={(e) => update('departmentId', e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Pilih bagian / unit --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="notes" className="block text-sm font-medium text-[#16231F]">
                  3. Keperluan Kunjungan Secara Singkat
                </label>
                <textarea
                  id="notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  placeholder="Tuliskan keterangan singkat mengenai keperluan kunjungan Anda"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="partySize" className="block text-sm font-medium text-[#16231F]">
                  4. Jumlah Orang yang Datang <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="partySize"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.partySize}
                  onChange={(e) => update('partySize', e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              {enableGuestPhoto && (
                <div>
                  <span className="block text-sm font-medium text-[#16231F]">
                    5. Foto Tamu <span className="text-xs font-normal text-[#52615C]">(opsional)</span>
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-[#FAFBF9] px-3 text-sm font-medium text-[#16231F] hover:bg-[#EDF3EF] cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
                      <span>Kamera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-[#FAFBF9] px-3 text-sm font-medium text-[#16231F] hover:bg-[#EDF3EF] cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
                      <span>Unggah</span>
                    </button>
                  </div>
                  {form.photoDataUrl && (
                    <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#E2E7E3] bg-[#FAFBF9] p-2.5">
                      <img
                        src={form.photoDataUrl}
                        alt="Pratinjau foto tamu"
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <div className="flex-1 text-xs text-[#0B3F30]">
                        <p className="inline-flex items-center gap-1 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Foto siap dikirim</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => update('photoDataUrl', '')}
                        className="rounded-lg p-2 text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                        aria-label="Hapus foto"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </fieldset>

          {/* Section E: Action Buttons */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2.5 rounded-xl bg-[#0B3F30] px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[#135D47] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Menyimpan Data...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Kirim Data Kunjungan</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={submitting}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl border border-[#CBD5CE] bg-white px-5 py-3.5 text-sm font-medium text-[#16231F] transition-colors hover:bg-[#F1F5F2] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset Formulir</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              disabled={submitting}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl border border-[#E2E7E3] bg-transparent px-5 py-3.5 text-sm font-medium text-[#52615C] transition-colors hover:bg-white hover:text-[#16231F] cursor-pointer whitespace-nowrap"
            >
              <span>Halaman Utama</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
