import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCheck,
  Eye,
  EyeOff,
  FileBarChart2,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import type {
  AppRole,
  AppUser,
  DashboardData,
  PublicConfig,
} from '../types.ts';
import {
  auth,
  authFetch,
  getFirebaseAuthErrorMessage,
  getMemorySessionToken,
  logOut,
  setMemorySessionToken,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { apiUrl } from '../lib/api.ts';
import {
  formatJakartaTime,
  formatRoleLabel,
  formatShortJakartaDate,
} from '../lib/formatters.ts';
import { SchoolLogo } from './SchoolLogo.tsx';
import { AdminVisitsTable } from './AdminVisitsTable.tsx';
import { AdminReportsView } from './AdminReportsView.tsx';
import { AdminSettingsView } from './AdminSettingsView.tsx';
import { AdminUsersView } from './AdminUsersView.tsx';
import { QrCodePosterPanel } from './QrCodeModal.tsx';

interface AdminDashboardProps {
  config: PublicConfig | null;
  onExitAdmin: () => void;
  onConfigUpdated: () => void;
}

type AdminSection = 'overview' | 'visits' | 'reports' | 'qr' | 'users' | 'settings';

const CHART_COLORS = ['#0B3F30', '#1E6B53', '#B88A2E', '#4F8A76', '#8FA89C', '#D6B975'];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  config,
  onExitAdmin,
  onConfigUpdated,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [hasPasswordAdmin, setHasPasswordAdmin] = useState<boolean | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [authError, setAuthError] = useState('');
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const googleLoginInProgressRef = useRef(false);

  // Username/Password login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Super Admin password setup state
  const [setupForm, setSetupForm] = useState({
    name: 'Super Admin LQBS',
    username: 'superadmin',
    email: 'sultankamile@gmail.com',
    password: '',
    confirmPassword: '',
  });

  // Self-service Change Password modal
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const extractServerError = (data: Record<string, unknown> | null): string => {
    if (!data) return '';
    if (typeof data.error === 'string') return data.error;
    if (
      data.error &&
      typeof data.error === 'object' &&
      'message' in data.error &&
      typeof (data.error as { message?: unknown }).message === 'string'
    ) {
      return (data.error as { message: string }).message;
    }
    if (typeof data.message === 'string') return data.message;
    return '';
  };

  const readJsonSafe = async (
    resp: Response,
  ): Promise<{ data: Record<string, unknown> | null; isJson: boolean }> => {
    const raw = await resp.text();
    if (!raw) return { data: null, isJson: false };
    try {
      return { data: JSON.parse(raw) as Record<string, unknown>, isJson: true };
    } catch {
      return { data: null, isJson: false };
    }
  };

  const fetchJsonWithRetry = useCallback(
    async (
      url: string,
      body: Record<string, unknown>,
    ): Promise<{ resp: Response; data: Record<string, unknown> | null; isJson: boolean }> => {
      const resolvedUrl =
        url.startsWith('http://') || url.startsWith('https://') ? url : apiUrl(url);
      const attempt = async () =>
        fetch(resolvedUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
        });

      let resp: Response;
      try {
        resp = await attempt();
      } catch {
        // Wait briefly and retry once for transient cold-start or network hiccups
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        resp = await attempt();
      }

      if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        resp = await attempt();
      }

      const parsed = await readJsonSafe(resp);
      return { resp, ...parsed };
    },
    [],
  );

  const checkAuthStatus = useCallback(async () => {
    try {
      const resp = await fetch(apiUrl('/api/auth/status'), {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const { data, isJson } = await readJsonSafe(resp);
        setHasPasswordAdmin(isJson && data ? Boolean(data.hasPasswordAdmin) : true);
      } else {
        setHasPasswordAdmin(true);
      }
    } catch {
      setHasPasswordAdmin(true);
    }
  }, []);

  const loadMe = useCallback(async (options?: { forceFirebase?: boolean; silentIfMissing?: boolean }) => {
    try {
      const resp = await authFetch('/api/auth/me', {}, { forceFirebase: options?.forceFirebase });
      const { data, isJson } = await readJsonSafe(resp);
      if (!resp.ok) {
        if (resp.status === 401) {
          setMemorySessionToken(null);
        }
        setCurrentUser(null);
        const serverMsg = isJson ? extractServerError(data) : '';
        if (!options?.silentIfMissing || resp.status !== 401) {
          setAuthError(
            serverMsg ||
              (isJson
                ? `Gagal memverifikasi akun (kode ${resp.status}). Silakan coba login dengan Username & Kata Sandi.`
                : `Server mengembalikan respons tidak valid (kode ${resp.status}). Silakan coba beberapa saat lagi.`),
          );
        }
        return false;
      }
      if (!isJson || !data?.user) {
        setCurrentUser(null);
        setAuthError(
          'Respons server tidak dapat dibaca. Pastikan halaman dimuat dari server aplikasi LQBS, lalu coba kembali.',
        );
        return false;
      }
      setCurrentUser(data.user as AppUser);
      setAuthError('');
      return true;
    } catch (err) {
      setCurrentUser(null);
      if (!options?.silentIfMissing) {
        const detail = err instanceof Error && err.message ? err.message : '';
        setAuthError(
          detail && detail.includes('Silakan masuk')
            ? detail
            : 'Tidak dapat memverifikasi sesi ke server. Periksa koneksi Anda lalu coba kembali.',
        );
      }
      return false;
    }
  }, []);

  const exchangeGoogleSession = useCallback(
    async (fbUser: FirebaseUser, options?: { forceRefresh?: boolean; silentIfMissing?: boolean }) => {
      try {
        const idToken = await fbUser.getIdToken(Boolean(options?.forceRefresh));
        const { resp, data, isJson } = await fetchJsonWithRetry('/api/auth/google', { idToken });
        if (!resp.ok) {
          setMemorySessionToken(null);
          setCurrentUser(null);
          const serverMsg = isJson ? extractServerError(data) : '';
          if (!options?.silentIfMissing || resp.status !== 401) {
            setAuthError(
              serverMsg ||
                (resp.status === 404 && !isJson
                  ? 'Endpoint login (/api) tidak ditemukan di hosting ini (404). Pastikan konfigurasi Vercel (vercel.json & database) sudah di-deploy ulang.'
                  : `Login Google ditolak oleh server (kode ${resp.status}). Gunakan email yang terdaftar atau login dengan Username & Kata Sandi.`),
            );
          }
          return false;
        }
        if (!isJson || typeof data?.token !== 'string' || !data.user) {
          setCurrentUser(null);
          setAuthError('Respons server tidak valid saat memproses login Google.');
          return false;
        }
        setMemorySessionToken(data.token);
        setCurrentUser(data.user as AppUser);
        setAuthError('');
        return true;
      } catch {
        setCurrentUser(null);
        if (!options?.silentIfMissing) {
          setAuthError(
            'Gagal terhubung ke server saat memverifikasi akun Google. Silakan coba kembali.',
          );
        }
        return false;
      }
    },
    [fetchJsonWithRetry],
  );

  const loadDashboard = useCallback(async () => {
    try {
      const resp = await authFetch('/api/admin/dashboard');
      if (resp.ok) {
        const { data, isJson } = await readJsonSafe(resp);
        if (isJson && data) {
          setDashboard(data as unknown as DashboardData);
        }
      }
    } catch {
      // Ignore silent poll errors
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (googleLoginInProgressRef.current) {
        setAuthReady(true);
        return;
      }
      if (getMemorySessionToken()) {
        await loadMe({ silentIfMissing: true });
      } else if (fbUser) {
        await exchangeGoogleSession(fbUser, { silentIfMissing: true });
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [checkAuthStatus, exchangeGoogleSession, loadMe]);

  useEffect(() => {
    if (!currentUser) return;
    void loadDashboard();
    const interval = window.setInterval(() => void loadDashboard(), 20_000);
    return () => window.clearInterval(interval);
  }, [currentUser, loadDashboard]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    setAuthError('');
    try {
      const { resp, data, isJson } = await fetchJsonWithRetry('/api/auth/login', {
        identifier: identifier.trim(),
        password,
      });
      if (!resp.ok) {
        const serverMsg = isJson ? extractServerError(data) : '';
        setAuthError(
          serverMsg ||
            (isJson
              ? 'Username/email atau kata sandi salah.'
              : resp.status === 404
                ? 'Endpoint login (/api) tidak ditemukan di hosting ini (404). Pastikan vercel.json dan variabel database sudah terpasang di Vercel.'
                : `Server belum merespons dengan benar (kode ${resp.status}). Silakan coba klik Masuk sekali lagi.`),
        );
        return;
      }
      if (!isJson || typeof data?.token !== 'string' || !data.user) {
        setAuthError(
          'Server tidak mengirim data sesi yang valid. Pastikan aplikasi dibuka melalui server aktif lalu coba kembali.',
        );
        return;
      }
      setMemorySessionToken(data.token);
      setCurrentUser(data.user as AppUser);
      setPassword('');
      setAuthError('');
    } catch {
      setAuthError(
        'Gagal terhubung ke server (jaringan terputus atau server sedang bersiap). Tunggu beberapa detik lalu klik Masuk kembali.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (setupForm.password.length < 8) {
      setAuthError('Kata sandi minimal 8 karakter demi keamanan.');
      return;
    }
    if (setupForm.password !== setupForm.confirmPassword) {
      setAuthError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSigningIn(true);
    try {
      const { resp, data, isJson } = await fetchJsonWithRetry('/api/auth/bootstrap', {
        name: setupForm.name.trim(),
        username: setupForm.username.trim(),
        email: setupForm.email.trim(),
        password: setupForm.password,
      });
      if (!resp.ok) {
        const serverMsg = isJson ? extractServerError(data) : '';
        setAuthError(
          serverMsg ||
            (isJson
              ? 'Gagal mengaktifkan kata sandi Super Admin.'
              : `Server belum merespons dengan benar (kode ${resp.status}).`),
        );
        if (resp.status === 403) setHasPasswordAdmin(true);
        return;
      }
      if (!isJson || typeof data?.token !== 'string' || !data.user) {
        setAuthError('Respons server tidak valid saat menyimpan akun Super Admin.');
        return;
      }
      setMemorySessionToken(data.token);
      setCurrentUser(data.user as AppUser);
      setHasPasswordAdmin(true);
      setSetupForm((prev) => ({ ...prev, password: '', confirmPassword: '' }));
    } catch {
      setAuthError('Gagal terhubung ke server. Periksa koneksi Anda lalu coba kembali.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogin = async () => {
    googleLoginInProgressRef.current = true;
    setSigningIn(true);
    setSigningInGoogle(true);
    setAuthError('');
    setMemorySessionToken(null);
    try {
      const credential = await signInWithGoogle();
      await exchangeGoogleSession(credential.user, { forceRefresh: true });
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    } finally {
      googleLoginInProgressRef.current = false;
      setSigningIn(false);
      setSigningInGoogle(false);
    }
  };

  const handleLogout = async () => {
    await logOut();
    setCurrentUser(null);
    setDashboard(null);
    setSection('overview');
  };

  const handleMarkRead = async (id: number) => {
    await authFetch(`/api/admin/notifications/${id}/read`, { method: 'POST' });
    await loadDashboard();
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/admin/notifications/read-all', { method: 'POST' });
    await loadDashboard();
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr('');
    setPwdMsg('');
    if (pwdForm.newPassword.length < 8) {
      setPwdErr('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdErr('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setPwdSaving(true);
    try {
      const resp = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setPwdErr(data.error || 'Gagal mengubah kata sandi.');
        return;
      }
      setPwdMsg('Kata sandi Anda berhasil diperbarui.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setCurrentUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
    } finally {
      setPwdSaving(false);
    }
  };

  const schoolName = config?.settings.schoolName ?? "SMP IT Lampung Qur'anic Boarding School";

  if (!authReady || hasPasswordAdmin === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFBF9] text-sm text-[#52615C]">
        Memeriksa sesi admin...
      </div>
    );
  }

  // Admin Login Gate (Password Setup on first run OR Username/Password + Google Sign-In)
  if (!currentUser) {
    const authInputClass =
      'mt-1.5 block w-full min-h-[46px] rounded-xl border border-[#CBD5CE] bg-white px-4 py-2.5 text-sm text-[#16231F] placeholder:text-[#7D8C86] focus:border-[#0B3F30] focus:outline-none focus:ring-2 focus:ring-[#0B3F30]/15';

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFBF9] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E7E3] bg-white p-7 sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-4 flex justify-center">
              <SchoolLogo src={config?.settings.logoUrl} size="lg" />
            </div>
            <p className="text-xs font-medium text-[#B88A2E]">{schoolName}</p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-[#0B3F30]">
              {hasPasswordAdmin ? 'Login Panel Admin' : 'Aktifkan Kata Sandi Super Admin'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#52615C]">
              {hasPasswordAdmin
                ? 'Masukkan username atau email serta kata sandi Anda untuk mengakses panel administrasi LQBS.'
                : 'Langkah pengamanan satu kali: buat kata sandi utama Super Admin agar tidak sembarang orang dapat masuk ke panel admin.'}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-left text-xs text-[#991B1B]"
            >
              {authError}
            </div>
          )}

          {!hasPasswordAdmin ? (
            <form onSubmit={handleBootstrapAdmin} className="mt-5 space-y-3.5 text-left">
              <label className="block text-xs font-medium text-[#16231F]">
                Username Super Admin
                <input
                  type="text"
                  required
                  value={setupForm.username}
                  onChange={(e) => setSetupForm({ ...setupForm, username: e.target.value })}
                  className={`${authInputClass} font-mono`}
                />
              </label>
              <label className="block text-xs font-medium text-[#16231F]">
                Email Super Admin
                <input
                  type="email"
                  required
                  value={setupForm.email}
                  onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[#16231F]">
                Buat Kata Sandi (min. 8 karakter)
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupForm.password}
                  onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                  placeholder="Minimal 8 karakter"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[#16231F]">
                Konfirmasi Kata Sandi
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupForm.confirmPassword}
                  onChange={(e) =>
                    setSetupForm({ ...setupForm, confirmPassword: e.target.value })
                  }
                  placeholder="Ulangi kata sandi"
                  className={authInputClass}
                />
              </label>
              <button
                type="submit"
                disabled={signingIn}
                className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B3F30] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#135D47] disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-4 w-4 text-[#E8CF8A]" aria-hidden="true" />
                <span>{signingIn ? 'Mengaktifkan...' : 'Simpan & Masuk ke Panel Admin'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4 text-left">
              <label className="block text-xs font-medium text-[#16231F]">
                Username atau Email
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="superadmin / kepseklqbs / petugastu"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[#16231F]">
                Kata Sandi
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className={`${authInputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#52615C] hover:text-[#0B3F30] cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
              <button
                type="submit"
                disabled={signingIn}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B3F30] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#135D47] disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-4 w-4 text-[#E8CF8A]" aria-hidden="true" />
                <span>{signingIn ? 'Memverifikasi...' : 'Masuk ke Panel Admin'}</span>
              </button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-[#7D8C86]">
            <span className="h-px flex-1 bg-[#E2E7E3]" />
            <span>atau</span>
            <span className="h-px flex-1 bg-[#E2E7E3]" />
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleLogin()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#CBD5CE] bg-white px-5 py-2.5 text-sm font-medium text-[#16231F] transition-colors hover:bg-[#F5F8F6] disabled:opacity-60 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-[#0B3F30]" aria-hidden="true" />
            <span>
              {signingInGoogle
                ? 'Membuka login Google...'
                : 'Masuk dengan Akun Google Terdaftar'}
            </span>
          </button>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52615C] hover:text-[#0B3F30] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Halaman Utama</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: {
    id: AdminSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    roles: AppRole[];
  }[] = [
    {
      id: 'overview',
      label: 'Dashboard',
      icon: LayoutDashboard,
      roles: ['SUPER_ADMIN', 'ADMIN_TU', 'KEPALA_SEKOLAH'],
    },
    {
      id: 'visits',
      label: 'Data Buku Tamu',
      icon: BookOpen,
      roles: ['SUPER_ADMIN', 'ADMIN_TU', 'KEPALA_SEKOLAH'],
    },
    {
      id: 'reports',
      label: 'Laporan & Rekap',
      icon: FileBarChart2,
      roles: ['SUPER_ADMIN', 'ADMIN_TU', 'KEPALA_SEKOLAH'],
    },
    {
      id: 'qr',
      label: 'QR Code',
      icon: QrCode,
      roles: ['SUPER_ADMIN', 'ADMIN_TU', 'KEPALA_SEKOLAH'],
    },
    {
      id: 'users',
      label: 'Pengguna',
      icon: Users,
      roles: ['SUPER_ADMIN'],
    },
    {
      id: 'settings',
      label: 'Pengaturan',
      icon: Settings,
      roles: ['SUPER_ADMIN'],
    },
  ];

  const allowedNav = navItems.filter((item) => item.roles.includes(currentUser.role));
  const unreadCount = dashboard?.stats.unreadNotifCount ?? 0;

  return (
    <div className="min-h-screen bg-[#FAFBF9] lg:flex">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#E2E7E3] bg-[#0B3F30] text-white transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/15 px-5 py-5">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolLogo src={config?.settings.logoUrl} size="sm" className="border-[#B88A2E]/60" />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-white">
                LQBS Admin
              </p>
              <p className="truncate text-[11px] text-[#E8CF8A]">
                {formatRoleLabel(currentUser.role)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-white/75 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#0B3F30]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-white/15 p-3">
          <button
            type="button"
            onClick={onExitAdmin}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Ke Halaman Tamu</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#F5D68E] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-[#E2E7E3] bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-[#16231F] hover:bg-[#F1F5F2] lg:hidden cursor-pointer"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-semibold text-[#16231F]">
              {allowedNav.find((n) => n.id === section)?.label}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Notifications Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E7E3] bg-white text-[#16231F] hover:bg-[#F5F8F6] cursor-pointer"
                aria-label="Notifikasi kunjungan"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B88A2E] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white shadow-lg sm:w-96">
                  <div className="flex items-center justify-between border-b border-[#E2E7E3] px-4 py-3">
                    <p className="text-xs font-semibold text-[#0B3F30]">
                      Notifikasi Tamu Baru ({unreadCount})
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B3F30] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Tandai semua dibaca</span>
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-[#E2E7E3] overflow-y-auto">
                    {(dashboard?.notifications ?? []).length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#52615C]">
                        Belum ada notifikasi tamu.
                      </p>
                    ) : (
                      (dashboard?.notifications ?? []).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => void handleMarkRead(n.id)}
                          className={`cursor-pointer px-4 py-3 text-xs transition-colors hover:bg-[#FAFBF9] ${
                            n.isRead ? 'bg-white' : 'bg-[#F5EFE0]/45'
                          }`}
                        >
                          <p className="font-semibold text-[#16231F]">{n.guestName}</p>
                          <p className="mt-0.5 text-[#52615C]">
                            {n.purposeName} · Menemui {n.personToMeet}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-[#7D8C86]">
                            {formatShortJakartaDate(n.createdAt)} · {formatJakartaTime(n.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPwdErr('');
                setPwdMsg('');
                setPwdModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E7E3] bg-white px-3 text-xs font-medium text-[#16231F] hover:bg-[#F5F8F6] cursor-pointer whitespace-nowrap"
              title="Ubah kata sandi akun saya"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#0B3F30]" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah Sandi</span>
            </button>

            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-[#16231F]">{currentUser.name}</p>
              <p className="text-[11px] text-[#52615C]">
                {currentUser.username ? `@${currentUser.username}` : currentUser.email}
              </p>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#0B3F30] sm:text-3xl">
                  Statistik Kunjungan
                </h1>
                <p className="text-sm text-[#52615C]">{schoolName}</p>
              </div>

              {/* KPI Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: 'Kunjungan Hari Ini',
                    value: dashboard?.stats.todayCount ?? 0,
                    sub: `${dashboard?.stats.activeNowCount ?? 0} sedang berkunjung`,
                  },
                  {
                    label: 'Kunjungan Bulan Ini',
                    value: dashboard?.stats.monthCount ?? 0,
                    sub: 'Akumulasi bulan berjalan',
                  },
                  {
                    label: 'Kunjungan Tahun Ini',
                    value: dashboard?.stats.yearCount ?? 0,
                    sub: 'Total tercatat tahun ini',
                  },
                  {
                    label: 'Wali Santri & Instansi',
                    value:
                      (dashboard?.stats.parentCount ?? 0) +
                      (dashboard?.stats.institutionCount ?? 0),
                    sub: `${dashboard?.stats.parentCount ?? 0} wali · ${dashboard?.stats.institutionCount ?? 0} instansi · ${dashboard?.stats.publicCount ?? 0} umum`,
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-[#E2E7E3] bg-white p-5"
                  >
                    <p className="text-xs font-medium text-[#52615C]">{kpi.label}</p>
                    <p className="mt-2 font-mono text-3xl font-semibold text-[#0B3F30] tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-xs text-[#7D8C86]">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Charts Grid */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
                  <h3 className="font-display text-base font-semibold text-[#0B3F30]">
                    Grafik Kunjungan Harian (14 Hari Terakhir)
                  </h3>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashboard?.dailySeries ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E7E3" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52615C' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52615C' }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Kunjungan" fill="#0B3F30" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
                  <h3 className="font-display text-base font-semibold text-[#0B3F30]">
                    Grafik Kunjungan Bulanan
                  </h3>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={dashboard?.monthlySeries ?? []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E7E3" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52615C' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52615C' }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="count"
                          name="Kunjungan"
                          stroke="#B88A2E"
                          strokeWidth={2.5}
                          dot={{ fill: '#0B3F30', r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
                  <h3 className="font-display text-base font-semibold text-[#0B3F30]">
                    Berdasarkan Kategori Tamu
                  </h3>
                  <div className="mt-4 h-64">
                    {(dashboard?.categorySeries ?? []).length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#52615C]">
                        Belum ada data kunjungan tercatat.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={dashboard?.categorySeries ?? []}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={82}
                            label
                          >
                            {(dashboard?.categorySeries ?? []).map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E7E3] bg-white p-5">
                  <h3 className="font-display text-base font-semibold text-[#0B3F30]">
                    Berdasarkan Tujuan Kunjungan
                  </h3>
                  <div className="mt-4 h-64">
                    {(dashboard?.purposeSeries ?? []).length === 0 ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#52615C]">
                        Belum ada data kunjungan tercatat.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={(dashboard?.purposeSeries ?? []).slice(0, 6)}
                          layout="vertical"
                          margin={{ left: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E7E3" />
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={145}
                            tick={{ fontSize: 11, fill: '#16231F' }}
                          />
                          <Tooltip />
                          <Bar dataKey="count" name="Kunjungan" fill="#1E6B53" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Visits */}
              <div className="overflow-hidden rounded-2xl border border-[#E2E7E3] bg-white">
                <div className="flex items-center justify-between border-b border-[#E2E7E3] px-5 py-4">
                  <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
                    Kunjungan Terbaru
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('visits')}
                    className="text-xs font-semibold text-[#0B3F30] hover:underline cursor-pointer"
                  >
                    Lihat semua
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E7E3] bg-[#F5F8F6] font-semibold text-[#52615C]">
                        <th className="px-4 py-2.5">Nomor</th>
                        <th className="px-4 py-2.5">Jam Masuk</th>
                        <th className="px-4 py-2.5">Nama Tamu</th>
                        <th className="px-4 py-2.5">Kategori</th>
                        <th className="px-4 py-2.5">Tujuan</th>
                        <th className="px-4 py-2.5">Menemui</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E7E3]">
                      {(dashboard?.recentVisits ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-[#52615C]">
                            Belum ada kunjungan tamu hari ini.
                          </td>
                        </tr>
                      ) : (
                        (dashboard?.recentVisits ?? []).map((v) => (
                          <tr key={v.id}>
                            <td className="px-4 py-3 font-mono font-semibold text-[#0B3F30] tabular-nums">
                              {v.visitNumber}
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-[#52615C]">
                              {formatShortJakartaDate(v.visitDate)} · {formatJakartaTime(v.checkInTime).replace(' WIB', '')}
                            </td>
                            <td className="px-4 py-3 font-medium text-[#16231F]">{v.guestName}</td>
                            <td className="px-4 py-3 text-[#52615C]">{v.categoryName}</td>
                            <td className="px-4 py-3 text-[#16231F]">{v.purposeName}</td>
                            <td className="px-4 py-3 text-[#16231F]">{v.personToMeet}</td>
                            <td className="px-4 py-3 font-semibold text-[#0B3F30]">
                              {v.status === 'SEDANG BERKUNJUNG' ? (
                                <span className="text-[#B45309]">Sedang Berkunjung</span>
                              ) : (
                                'Selesai'
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VISITS */}
          {section === 'visits' && (
            <AdminVisitsTable
              role={currentUser.role}
              categories={config?.categories ?? []}
              purposes={config?.purposes ?? []}
              onDataChanged={() => void loadDashboard()}
            />
          )}

          {/* REPORTS */}
          {section === 'reports' && (
            <AdminReportsView
              settings={config?.settings ?? null}
              categories={config?.categories ?? []}
              purposes={config?.purposes ?? []}
            />
          )}

          {/* QR CODE */}
          {section === 'qr' && (
            <div className="space-y-4">
              <div className="no-print text-center">
                <h2 className="font-display text-2xl font-semibold text-[#0B3F30]">
                  QR Code Buku Tamu Digital
                </h2>
                <p className="text-sm text-[#52615C]">
                  Unduh atau cetak untuk ditempel di meja resepsionis atau gerbang masuk sekolah.
                </p>
              </div>
              <QrCodePosterPanel config={config} />
            </div>
          )}

          {/* USERS (SUPER_ADMIN only) */}
          {section === 'users' && currentUser.role === 'SUPER_ADMIN' && (
            <AdminUsersView currentUser={currentUser} />
          )}

          {/* SETTINGS (SUPER_ADMIN only) */}
          {section === 'settings' && currentUser.role === 'SUPER_ADMIN' && (
            <AdminSettingsView onConfigUpdated={onConfigUpdated} />
          )}
        </main>
      </div>

      {/* Self-service Change Password Modal */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06241B]/60 p-4">
          <form
            onSubmit={handleChangeOwnPassword}
            className="w-full max-w-md rounded-2xl border border-[#E2E7E3] bg-white p-6"
          >
            <div className="flex items-center justify-between border-b border-[#E2E7E3] pb-3">
              <h3 className="font-display text-lg font-semibold text-[#0B3F30]">
                Ubah Kata Sandi Akun Saya
              </h3>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="rounded-lg p-1 text-[#52615C] hover:bg-[#F1F5F2] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {pwdErr && (
                <div className="rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]">
                  {pwdErr}
                </div>
              )}
              {pwdMsg && (
                <div className="rounded-lg border border-[#0B3F30]/25 bg-[#E9F2EE] p-2.5 text-xs text-[#0B3F30]">
                  {pwdMsg}
                </div>
              )}
              {currentUser.hasPassword && (
                <label className="block text-xs font-medium text-[#52615C]">
                  Kata Sandi Saat Ini
                  <input
                    type="password"
                    required
                    value={pwdForm.currentPassword}
                    onChange={(e) =>
                      setPwdForm({ ...pwdForm, currentPassword: e.target.value })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[#CBD5CE] px-3 text-sm"
                  />
                </label>
              )}
              <label className="block text-xs font-medium text-[#52615C]">
                Kata Sandi Baru (min. 8 karakter)
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[#CBD5CE] px-3 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-[#52615C]">
                Konfirmasi Kata Sandi Baru
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwdForm.confirmPassword}
                  onChange={(e) =>
                    setPwdForm({ ...pwdForm, confirmPassword: e.target.value })
                  }
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[#CBD5CE] px-3 text-sm"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="rounded-xl border border-[#CBD5CE] px-4 py-2 text-sm font-medium cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={pwdSaving}
                className="rounded-xl bg-[#0B3F30] px-5 py-2 text-sm font-semibold text-white hover:bg-[#135D47] cursor-pointer"
              >
                {pwdSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
