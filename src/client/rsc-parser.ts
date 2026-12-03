/**
 * Helpers for decoding Next.js App Router `__next_f.push(...)` flight chunks
 * and `text/x-component` RSC Server Action payloads.
 */

const NEXT_F_PUSH_MARKER = 'self.__next_f.push([';

/**
 * Scan HTML for `self.__next_f.push([type, "..."])` calls and return the
 * decoded string payloads in stream order. Uses a linear scanner rather than
 * complex regexes to safely handle multi-megabyte SSR HTML documents.
 */
export function extractNextFlightChunks(html: string): string[] {
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < html.length) {
    const markerIdx = html.indexOf(NEXT_F_PUSH_MARKER, cursor);
    if (markerIdx === -1) break;

    let pos = markerIdx + NEXT_F_PUSH_MARKER.length;
    // Skip whitespace and numeric chunk type (e.g. `1,`)
    while (pos < html.length && /\s/.test(html[pos])) pos++;
    while (pos < html.length && /\d/.test(html[pos])) pos++;
    while (pos < html.length && /\s/.test(html[pos])) pos++;

    if (html[pos] !== ',') {
      cursor = pos;
      continue;
    }
    pos++;
    while (pos < html.length && /\s/.test(html[pos])) pos++;

    const quote = html[pos];
    if (quote !== '"' && quote !== "'") {
      cursor = pos;
      continue;
    }

    const parsedString = scanQuotedLiteral(html, pos);
    if (!parsedString) {
      cursor = pos + 1;
      continue;
    }

    const rawLiteral = html.slice(pos, parsedString.endIndex);
    try {
      const decoded =
        quote === '"'
          ? (JSON.parse(rawLiteral) as string)
          : decodeSingleQuotedJsString(rawLiteral.slice(1, -1));
      chunks.push(decoded);
    } catch {
      // Ignore malformed chunk and keep scanning
    }

    cursor = parsedString.endIndex;
  }

  return chunks;
}

function scanQuotedLiteral(text: string, startQuoteIdx: number): { endIndex: number } | null {
  const quote = text[startQuoteIdx];
  let i = startQuoteIdx + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) {
      return { endIndex: i + 1 };
    }
    i++;
  }
  return null;
}

function decodeSingleQuotedJsString(inner: string): string {
  // Convert single-quoted JS string escapes into JSON double-quoted string
  const escapedForJson = inner
    .replace(/\\'/g, "'")
    .replace(/(?<!\\)"/g, '\\"');
  return JSON.parse(`"${escapedForJson}"`) as string;
}

/**
 * Decode and concatenate all `__next_f.push(...)` string chunks from SSR HTML.
 */
export function decodeNextFlightStream(html: string): string {
  return extractNextFlightChunks(html).join('');
}

/**
 * Extract a balanced JSON object or array starting at `startIndex` (which must
 * point to `{` or `[`). Returns null if unbalanced or invalid JSON.
 */
export function extractJsonValueAt<T = unknown>(
  text: string,
  startIndex: number,
): { value: T; endIndex: number } | null {
  const openChar = text[startIndex];
  if (openChar !== '{' && openChar !== '[') return null;
  const closeChar = openChar === '{' ? '}' : ']';

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        const slice = text.slice(startIndex, i + 1);
        try {
          return {
            value: JSON.parse(slice) as T,
            endIndex: i + 1,
          };
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

/**
 * Find all occurrences of `"<propertyName>": <object|array>` in a decoded RSC
 * flight stream and parse their balanced JSON values.
 */
export function findJsonPropertyValues<T = unknown>(
  stream: string,
  propertyName: string,
): T[] {
  const results: T[] = [];
  const needle = `"${propertyName}":`;
  let cursor = 0;

  while (cursor < stream.length) {
    const idx = stream.indexOf(needle, cursor);
    if (idx === -1) break;

    let pos = idx + needle.length;
    while (pos < stream.length && /\s/.test(stream[pos])) pos++;

    const ch = stream[pos];
    if (ch === '{' || ch === '[') {
      const extracted = extractJsonValueAt<T>(stream, pos);
      if (extracted) {
        results.push(extracted.value);
        cursor = extracted.endIndex;
        continue;
      }
    }
    cursor = pos + 1;
  }

  return results;
}

/**
 * Strip Next.js RSC `$D` date prefix (e.g. `"$D2026-12-04T17:20:00.000Z"`).
 */
export function stripRscDatePrefix(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.startsWith('$D') ? value.slice(2) : value;
}

/**
 * Parse an RSC flight stream (`id:payload` lines, as returned in `text/x-component`
 * or decoded from `__next_f`) into a map keyed by row ID (hex or numeric).
 */
export function parseRscFlightRows(stream: string): Map<string, unknown> {
  const rows = new Map<string, unknown>();
  const lines = stream.split(/\r?\n/);

  for (const line of lines) {
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const id = line.slice(0, colonIdx).trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) continue;

    const rawPayload = line.slice(colonIdx + 1);
    if (!rawPayload) continue;

    // Skip module/hint/symbol lines like `I[...]`, `HL[...]`, `E{...}`?
    // Note: `E{...}` is a Next.js serialized Error row; parse it with a marker.
    if (rawPayload.startsWith('E{')) {
      try {
        rows.set(id, { __rscError: true, ...(JSON.parse(rawPayload.slice(1)) as Record<string, unknown>) });
      } catch {
        rows.set(id, { __rscError: true, raw: rawPayload });
      }
      continue;
    }

    const first = rawPayload[0];
    if (first === '{' || first === '[' || first === '"' || first === 't' || first === 'f' || first === 'n' || first === '-' || (first >= '0' && first <= '9')) {
      try {
        rows.set(id, JSON.parse(rawPayload));
      } catch {
        rows.set(id, rawPayload);
      }
    } else {
      rows.set(id, rawPayload);
    }
  }

  return rows;
}

/**
 * Recursively resolve RSC `$<id>` / `$@<id>` / `$D<iso>` / `$undefined` references
 * inside a parsed RSC value using the row map.
 */
export function resolveRscReferences(
  value: unknown,
  rows: Map<string, unknown>,
  seen = new Set<string>(),
): unknown {
  if (typeof value === 'string') {
    if (value === '$undefined') return undefined;
    if (value.startsWith('$D')) return value.slice(2);
    if (value.startsWith('$@')) {
      const refId = value.slice(2);
      if (rows.has(refId) && !seen.has(refId)) {
        seen.add(refId);
        return resolveRscReferences(rows.get(refId), rows, seen);
      }
      return value;
    }
    if (/^\$[a-zA-Z0-9_-]+$/.test(value)) {
      const refId = value.slice(1);
      if (rows.has(refId) && !seen.has(refId)) {
        seen.add(refId);
        return resolveRscReferences(rows.get(refId), rows, seen);
      }
    }
    if (/^\$[a-zA-Z0-9_-]+:/.test(value)) {
      const [head, ...pathParts] = value.slice(1).split(':');
      if (rows.has(head) && !seen.has(head)) {
        seen.add(head);
        let target: unknown = resolveRscReferences(rows.get(head), rows, seen);
        for (const key of pathParts) {
          if (target == null || typeof target !== 'object') {
            target = undefined;
            break;
          }
          if (Array.isArray(target)) {
            const idx = Number(key);
            target = Number.isInteger(idx) ? target[idx] : undefined;
          } else {
            target = (target as Record<string, unknown>)[key];
          }
        }
        if (target !== undefined) return target;
      }
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveRscReferences(item, rows, new Set(seen)));
  }

  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = resolveRscReferences(v, rows, new Set(seen));
    }
    return out;
  }

  return value;
}

export class StaleServerActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleServerActionError';
  }
}

/**
 * Parse a `text/x-component` Server Action response from `getSeatplanAction`.
 * Throws `StaleServerActionError` if Next.js reports a missing/stale action ID.
 */
export function parseSeatplanRscResponse(rscText: string): Record<string, unknown> {
  const trimmed = rscText.trim();
  if (!trimmed) {
    throw new Error('Empty RSC response from getSeatplanAction');
  }
  if (/server action not found/i.test(trimmed)) {
    throw new StaleServerActionError('Server action not found');
  }

  const rows = parseRscFlightRows(trimmed);

  // Check for explicit Next.js RSC error row (`E{digest:...}`)
  for (const row of rows.values()) {
    if (row && typeof row === 'object' && '__rscError' in row) {
      const errObj = row as Record<string, unknown>;
      const msg = String(errObj.message ?? errObj.digest ?? 'RSC Server Action error');
      if (/action|not found|digest/i.test(msg)) {
        throw new StaleServerActionError(msg);
      }
      throw new Error(msg);
    }
  }

  // Prefer row "1" if it holds the action return object, otherwise scan rows for { success, data }
  const candidates: unknown[] = [];
  if (rows.has('1')) candidates.push(rows.get('1'));
  for (const [id, val] of rows.entries()) {
    if (id !== '1') candidates.push(val);
  }

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      ('success' in candidate || 'data' in candidate)
    ) {
      const resolved = resolveRscReferences(candidate, rows) as Record<string, unknown>;
      if ('success' in resolved || ('data' in resolved && resolved.data && typeof resolved.data === 'object')) {
        return resolved;
      }
    }
  }

  // Fallback: raw JSON response (e.g. if a mock or proxy returned direct JSON)
  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      // fall through
    }
  }

  throw new Error(`Unable to locate seatplan payload in text/x-component response (rows: ${rows.size})`);
}
