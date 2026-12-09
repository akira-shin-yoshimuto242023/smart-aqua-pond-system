const DEFAULT_API_URL = "http://localhost:5000/api";

function isLoopbackHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

// The dashboard can be opened from another device, e.g. a phone at
// http://192.168.1.40:3000. On that device "localhost" is the phone itself,
// so a loopback API address is replaced with the host that served the page.
export function getApiBaseUrl() {
  const configured = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  if (typeof window === "undefined") return configured || DEFAULT_API_URL;

  const { protocol, hostname } = window.location;
  if (!configured) return `${protocol}//${hostname}:5000/api`;

  try {
    const url = new URL(configured);
    if (isLoopbackHost(url.hostname) && !isLoopbackHost(hostname)) {
      return `${protocol}//${hostname}:5000/api`;
    }
    return configured;
  } catch {
    return configured;
  }
}

// Backend origin for files served outside /api, such as /ai-snapshots.
export const API_ORIGIN = getApiBaseUrl().replace(/\/api\/?$/, "");

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("smart_aqua_token");
}

export async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined" && path !== "/auth/login") {
      window.localStorage.removeItem("smart_aqua_token");
    }
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
}
