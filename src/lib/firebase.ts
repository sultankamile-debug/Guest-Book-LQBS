import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { apiUrl } from './api.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Held strictly in JS memory (never written to localStorage or sessionStorage)
let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const msg = err instanceof Error ? err.message : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Jendela login Google diblokir oleh browser. Izinkan pop-up, buka aplikasi di tab baru, atau gunakan login Username & Kata Sandi di atas.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google tertutup sebelum selesai (umum terjadi di tampilan pratinjau). Silakan coba lagi, buka aplikasi di tab baru, atau gunakan login Username & Kata Sandi.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login Google sebelumnya dibatalkan. Silakan klik kembali tombol login Google.';
    case 'auth/unauthorized-domain':
      return 'Domain ini belum diizinkan untuk login Google Firebase. Silakan gunakan login Username & Kata Sandi di atas.';
    case 'auth/operation-not-allowed':
      return 'Metode login Google belum diaktifkan pada proyek Firebase. Silakan gunakan login Username & Kata Sandi di atas.';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return 'Login Google pop-up tidak didukung di tampilan ini. Silakan buka aplikasi di tab baru atau gunakan login Username & Kata Sandi.';
    case 'auth/network-request-failed':
      return 'Koneksi ke layanan login Google gagal. Periksa jaringan internet Anda lalu coba lagi.';
    case 'auth/internal-error':
      return 'Terjadi kendala pada jendela login Google. Coba muat ulang halaman atau gunakan login Username & Kata Sandi.';
    default:
      if (msg.includes('popup-closed')) {
        return 'Jendela login Google tertutup sebelum selesai. Silakan coba lagi atau gunakan login Username & Kata Sandi.';
      }
      if (msg.includes('popup-blocked')) {
        return 'Jendela login Google diblokir oleh browser. Izinkan pop-up atau gunakan login Username & Kata Sandi.';
      }
      return 'Login Google tidak dapat diselesaikan. Silakan coba kembali, buka aplikasi di tab baru, atau gunakan login Username & Kata Sandi.';
  }
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export async function logOut() {
  if (memorySessionToken) {
    try {
      await fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Authorization: `Bearer ${memorySessionToken}`,
          'X-LQBS-Session': memorySessionToken,
        },
      });
    } catch {
      // Ignore network errors during logout
    }
    memorySessionToken = null;
  }
  try {
    await signOut(auth);
  } catch {
    // Ignore Firebase sign-out errors if user signed in solely via password
  }
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
  options?: { forceFirebase?: boolean },
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  if (!options?.forceFirebase && memorySessionToken) {
    headers.set('Authorization', `Bearer ${memorySessionToken}`);
    headers.set('X-LQBS-Session', memorySessionToken);
  } else {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Silakan masuk terlebih dahulu.');
    }
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resolvedUrl =
    input.startsWith('http://') || input.startsWith('https://') ? input : apiUrl(input);
  return fetch(resolvedUrl, { credentials: 'same-origin', ...init, headers });
}
