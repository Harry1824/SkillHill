import type { ApiResponse, ApiErrorResponse, ApiErrorDetail } from "@skillhill/contracts";

/**
 * Resolves the API base URL.
 * - In browser environment: Defaults to same-origin relative paths ("") so Vercel can safely proxy /api to Render.
 *   If NEXT_PUBLIC_API_URL is explicitly set to an absolute URL, that URL will be used instead.
 * - In server environment (SSR / Node): Requires an absolute target URL.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const publicUrl = process.env.NEXT_PUBLIC_API_URL;
    if (publicUrl && publicUrl.trim() !== "" && publicUrl.startsWith("http")) {
      return publicUrl.replace(/\/+$/, "");
    }
    return "";
  }
  return (
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:5000"
  ).replace(/\/+$/, "");
}

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(errorResponse: ApiErrorResponse["error"]) {
    super(errorResponse.message);
    this.name = "ApiClientError";
    this.statusCode = errorResponse.statusCode;
    this.code = errorResponse.code;
    this.details = errorResponse.details;
  }
}

export async function apiClient<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const apiBase = getApiBaseUrl();
  const url = endpoint.startsWith("http")
    ? endpoint
    : `${apiBase}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("X-SkillHill-Client")) {
    headers.set("X-SkillHill-Client", "1");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: "include", // Ensures auth cookies are transmitted
    });
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error && (err.name === "TypeError" || err.message.includes("fetch"))
        ? `Unable to connect to SkillHill API server (${url.replace(/\?.*/, "")}). Please ensure the service is running.`
        : err instanceof Error
        ? err.message
        : "Network error occurred";

    throw new ApiClientError({
      message: errorMsg,
      code: "NETWORK_ERROR",
      statusCode: 0,
      timestamp: new Date().toISOString(),
    });
  }

  // If 401 and not already a refresh or login call, attempt token refresh and retry once
  if (response.status === 401 && !endpoint.includes("/auth/refresh") && !endpoint.includes("/auth/login")) {
    const isAdminCall = endpoint.includes("/api/admin/") || endpoint.includes("/admin/auth");
    const refreshUrl = isAdminCall ? `${apiBase}/api/admin/auth/refresh` : `${apiBase}/api/auth/refresh`;

    try {
      const refreshRes = await fetch(refreshUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-SkillHill-Client": "1" },
        credentials: "include",
      });
      if (refreshRes.ok) {
        response = await fetch(url, {
          ...options,
          headers,
          credentials: "include",
        });
      }
    } catch {
      // refresh failed; proceed with original response
    }
  }

  let json: any = null;
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      json = await response.json();
    } catch {
      json = null;
    }
  }

  if (!response.ok || !json || !json.success) {
    let errorMessage = "Request failed";
    let errorCode = "HTTP_ERROR";
    let errorDetails: ApiErrorDetail[] | undefined = undefined;

    if (json?.error) {
      errorMessage = json.error.message || errorMessage;
      errorCode = json.error.code || errorCode;
      errorDetails = Array.isArray(json.error.details) ? (json.error.details as ApiErrorDetail[]) : undefined;

      if (Array.isArray(json.error.details) && json.error.details.length > 0) {
        const detailSummaries = json.error.details
          .map((d: any) => (d.field ? `${d.field}: ${d.message}` : d.message))
          .filter(Boolean);
        if (detailSummaries.length > 0 && !errorMessage.includes(detailSummaries[0])) {
          errorMessage = `${errorMessage} (${detailSummaries.join("; ")})`;
        }
      }
    } else if (json?.message) {
      errorMessage = json.message;
    } else if (!response.ok) {
      if (response.status === 401) {
        errorMessage = "Invalid credentials or session expired. Please sign in again.";
        errorCode = "UNAUTHORIZED";
      } else if (response.status === 403) {
        errorMessage = "You do not have permission to perform this action.";
        errorCode = "FORBIDDEN";
      } else if (response.status === 404) {
        errorMessage = "The requested resource was not found.";
        errorCode = "NOT_FOUND";
      } else if (response.status >= 500) {
        errorMessage = `Internal server error (${response.status}). Please try again later.`;
        errorCode = "SERVER_ERROR";
      } else {
        errorMessage = response.statusText || `Request failed with status ${response.status}`;
      }
    }

    throw new ApiClientError({
      message: errorMessage,
      code: errorCode,
      statusCode: response.status,
      details: errorDetails,
      timestamp: new Date().toISOString(),
    });
  }

  // Ensure json.data exists for consistent consumption
  if (json.data === undefined) {
    json.data = json;
  }

  return json as ApiResponse<T>;
}
