export type FetchJsonOptions = {
  /** Send no-store/no-cache headers (used for live API data). */
  noStore?: boolean;
  /** Append a timestamp query parameter to bypass the browser cache. */
  cacheBust?: boolean;
};

/**
 * Fetch JSON without breaking the dashboard when a resource is unavailable,
 * but always log the failure so an outage is distinguishable from empty data.
 */
export async function fetchJsonSafe<T>(
  url: string,
  fallback: T,
  options: FetchJsonOptions = {}
): Promise<T> {
  const { noStore = false, cacheBust = false } = options;
  try {
    const target = cacheBust ? `${url}${url.includes("?") ? "&" : "?"}_ts=${Date.now()}` : url;
    const res = await fetch(
      target,
      noStore
        ? { cache: "no-store", headers: { pragma: "no-cache", "cache-control": "no-cache" } }
        : undefined
    );
    if (!res.ok) {
      console.warn(`[fetchJsonSafe] HTTP ${res.status} ${res.statusText} untuk ${target}`);
      return fallback;
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("json")) {
      console.warn(`[fetchJsonSafe] Respons bukan JSON (${contentType || "tanpa content-type"}) untuk ${target}`);
      return fallback;
    }
    return (await res.json()) as T;
  } catch (error) {
    console.warn(`[fetchJsonSafe] Gagal mengambil ${url}:`, error);
    return fallback;
  }
}
