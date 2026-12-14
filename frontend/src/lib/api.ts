const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  errors?: { path: string; message: string }[];
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("reminder_crm_token");
}

export function setToken(token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("reminder_crm_token", token);
}

export function clearToken() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("reminder_crm_token");
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });
  } catch {
    return {
      success: false,
      message:
        "Unable to connect to the backend API server. Make sure the backend and PostgreSQL database are running.",
      data: null as T,
    };
  }

  if (res.status === 401 && typeof window !== "undefined") {
    const isLoginEndpoint = endpoint.startsWith("/auth/login");
    if (!isLoginEndpoint) {
      clearToken();
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
  }

  const json = (await res.json().catch(() => ({
    success: false,
    message: "Invalid server response",
    data: null,
  }))) as ApiResponse<T>;

  if (!res.ok && json.success !== false) {
    return {
      success: false,
      message: json.message || `Request failed (${res.status})`,
      data: json.data,
    };
  }

  return json;
}
