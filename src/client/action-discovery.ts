/**
 * Dynamic Next.js Server Action ID discovery for Scope Cinemas `getSeatplanAction`.
 */

export const FALLBACK_SEATPLAN_ACTION_ID = '7f31394372dca8bc33eae311f76319660ebe67f9e4';

let cachedSeatplanActionId: string | null = null;

export interface ActionDiscoveryOptions {
  forceRefresh?: boolean;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export function getCachedSeatplanActionId(): string | null {
  return cachedSeatplanActionId;
}

export function invalidateSeatplanActionCache(): void {
  cachedSeatplanActionId = null;
}

export function setCachedSeatplanActionId(actionId: string): void {
  cachedSeatplanActionId = actionId;
}

/**
 * Extract candidate showtimes page JS chunk URLs from `/movies/<slug>/showtimes` HTML.
 * Supports both `/_next/static/chunks/...` script tags and RSC `static/chunks/...` references,
 * with URL-encoded (`%5Bslug%5D`) or literal (`[slug]`) segments.
 */
export function extractShowtimesChunkUrls(html: string, baseUrl: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const normalizedBase = baseUrl.replace(/\/+$/, '');

  // Match either `/_next/static/chunks/...showtimes/page-*.js` or `static/chunks/...showtimes/page-*.js`
  const chunkPattern =
    /(?:\/_next\/)?static\/chunks\/app\/(?:\(app\)\/)?movies\/(?:%5Bslug%5D|\[slug\])\/showtimes\/page-[a-zA-Z0-9._-]+\.js/gi;

  const matches = html.match(chunkPattern) ?? [];
  for (const rawMatch of matches) {
    const withPrefix = rawMatch.startsWith('/_next/')
      ? rawMatch
      : rawMatch.startsWith('_next/')
        ? `/${rawMatch}`
        : `/_next/${rawMatch.replace(/^\/+/, '')}`;
    const absoluteUrl = `${normalizedBase}${withPrefix}`;
    if (!seen.has(absoluteUrl)) {
      seen.add(absoluteUrl);
      candidates.push(absoluteUrl);
    }
  }

  // Fallback: broader match for any `showtimes/page-*.js` chunk under `/_next/static/chunks/`
  if (candidates.length === 0) {
    const broadPattern = /(?:\/_next\/)?static\/chunks\/[^"'\s\\]*showtimes\/page-[a-zA-Z0-9._-]+\.js/gi;
    const broadMatches = html.match(broadPattern) ?? [];
    for (const rawMatch of broadMatches) {
      const withPrefix = rawMatch.startsWith('/_next/')
        ? rawMatch
        : `/_next/${rawMatch.replace(/^\/+/, '')}`;
      const absoluteUrl = `${normalizedBase}${withPrefix}`;
      if (!seen.has(absoluteUrl)) {
        seen.add(absoluteUrl);
        candidates.push(absoluteUrl);
      }
    }
  }

  return candidates;
}

/**
 * Extract the hex Server Action hash registered with `"getSeatplanAction"` from
 * Next.js client bundle JS (e.g. `(0,ef.createServerReference)("<hash>",...,"getSeatplanAction")`).
 * Note: Next.js 15 action hashes are typically 40–42 hex chars (we accept 32–64).
 */
export function extractSeatplanActionIdFromJs(jsSource: string): string | null {
  const patterns = [
    /createServerReference\)?\(\s*["']([a-f0-9]{32,64})["']\s*,[^;()]{0,200},\s*["']getSeatplanAction["']\s*\)/i,
    /["']([a-f0-9]{32,64})["']\s*,\s*[^;()]{1,180},\s*["']getSeatplanAction["']/i,
  ];

  for (const pattern of patterns) {
    const match = jsSource.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Discover and cache the `getSeatplanAction` Server Action ID from showtimes HTML.
 * Falls back to `FALLBACK_SEATPLAN_ACTION_ID` if chunk lookup or extraction fails.
 */
export async function discoverSeatplanActionId(
  html: string,
  baseUrl: string,
  options: ActionDiscoveryOptions = {},
): Promise<string> {
  if (cachedSeatplanActionId && !options.forceRefresh) {
    return cachedSeatplanActionId;
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const chunkUrls = extractShowtimesChunkUrls(html, baseUrl);

  for (const chunkUrl of chunkUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(chunkUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'ScopeCinemasMCP/1.0 (+read-only)',
        },
        signal: controller.signal,
      });
      if (!res.ok) continue;

      const jsText = await res.text();
      const extracted = extractSeatplanActionIdFromJs(jsText);
      if (extracted) {
        cachedSeatplanActionId = extracted;
        return extracted;
      }
    } catch {
      // Try next candidate chunk or fall back
    } finally {
      clearTimeout(timer);
    }
  }

  cachedSeatplanActionId = FALLBACK_SEATPLAN_ACTION_ID;
  return FALLBACK_SEATPLAN_ACTION_ID;
}
