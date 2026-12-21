import type { AppRole } from '../types.ts';

export const JAKARTA_TZ = 'Asia/Jakarta';

export function formatJakartaDate(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortJakartaDate(dateStrOrIso: string): string {
  if (!dateStrOrIso) return '-';
  // Handle YYYY-MM-DD safely in Jakarta timezone
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStrOrIso)) {
    const [y, m, d] = dateStrOrIso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  }
  const date = new Date(dateStrOrIso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatJakartaTime(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return '-';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date) + ' WIB'
  );
}

export function formatJakartaClock(now: Date): string {
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now) + ' WIB'
  );
}

export function getJakartaDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || minutes < 0) return '-';
  if (minutes < 1) return '< 1 menit';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} menit`;
}

export function formatRoleLabel(role: AppRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'ADMIN_TU':
      return 'Admin / Petugas TU';
    case 'KEPALA_SEKOLAH':
      return 'Kepala Sekolah';
    default:
      return role;
  }
}

export function sanitizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  return digits;
}

export function safeImageSrc(url: string | undefined | null, fallback: string): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return fallback;
}
