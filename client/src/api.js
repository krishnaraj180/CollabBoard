export const AUTH_EXPIRED_EVENT = "collabboard:auth-expired";
export const SESSION_CHECK_EVENT = "collabboard:session-check";
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include",
      body:
        options.body instanceof FormData || !options.body || headers["Content-Type"] !== "application/json"
          ? options.body
          : JSON.stringify(options.body),
    });
  } catch {
    const err = new Error("Unable to connect to the CollabBoard server. Please try again.");
    err.code = "SERVER_UNAVAILABLE";
    throw err;
  }

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    const isLoginRequest = path === "/api/auth/login";
    const message = res.status === 401 && !isLoginRequest
      ? "Your session has expired. Please sign in again."
      : data.error || (res.status >= 500
        ? "The CollabBoard server is unavailable. Please try again."
        : "Request failed");
    const err = new Error(message);
    err.status = res.status;
    err.details = data.details;
    if (res.status === 401 && path !== "/api/auth/login" && typeof window !== "undefined") {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    throw err;
  }
  return data;
}
