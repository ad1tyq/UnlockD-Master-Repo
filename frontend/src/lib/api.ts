// Thin fetch wrapper for talking to the UnlockD FastAPI backend.
//
// Every other feature in this app (Transactions, Budgets, Splits, Analytics,
// Transaction Management) is intentionally local-only, running entirely on
// localStorage with no server involved. Goals is the exception: it is the
// feature that actually round-trips through this API, so this file is the
// real bridge between frontend and backend.
//
// Base URL resolution order:
//   1. VITE_API_URL env var (set it in frontend/.env, see .env.example)
//   2. http://localhost:8000 (the default when you run the backend locally)

export const API_BASE_URL: string =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
    } catch {
      // response wasn't JSON — fall back to statusText
    }
    throw new ApiError(detail, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
