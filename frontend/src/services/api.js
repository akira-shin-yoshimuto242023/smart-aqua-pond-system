const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

// Backend origin for files served outside /api, such as /ai-snapshots.
export const API_ORIGIN = API_URL.replace(/\/api\/?$/, "");

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("smart_aqua_token");
}

export async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_URL}${path}`, {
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
