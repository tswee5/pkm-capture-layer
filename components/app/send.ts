// fetch() for the app's own API: never throws, and always says what went wrong.
export async function send<T = unknown>(
  url: string,
  method = "GET",
  body?: unknown,
  options: { keepalive?: boolean } = {}, // keepalive: finish even if the page is closed
): Promise<{ data: T; error: null } | { data: null; error: string; details?: unknown }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      ...options,
    });
    // An expired login is answered with a redirect to the login page, which
    // would otherwise look like success.
    if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
      return { data: null, error: res.redirected || res.ok ? "you're signed out. Reload to sign in again" : res.statusText || "server error" };
    }
    const data = await res.json();
    return res.ok ? { data, error: null } : { data: null, error: data.error ?? (res.statusText || "server error"), details: data };
  } catch {
    return { data: null, error: "check your connection" };
  }
}
