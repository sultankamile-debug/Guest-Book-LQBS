const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

/**
 * Resolves an API path against optional VITE_API_BASE_URL (for separate static frontend deploys).
 * Defaults to same-origin relative paths when VITE_API_BASE_URL is not set.
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return rawBaseUrl ? `${rawBaseUrl}${normalized}` : normalized;
}
