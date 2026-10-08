/** Returns a canonical origin only when it is safe to publish in robots/sitemaps. */
export function getPublicOrigin(raw: string | undefined, production: boolean): string | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (production && url.protocol !== "https:") return null;
    if (url.protocol === "https:") return url.origin;
    if (!production && url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return url.origin;
    return null;
  } catch { return null; }
}
