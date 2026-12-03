import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  decodeNextFlightStream,
  extractJsonValueAt,
  extractNextFlightChunks,
  findJsonPropertyValues,
  parseRscFlightRows,
  parseSeatplanRscResponse,
  resolveRscReferences,
  StaleServerActionError,
  stripRscDatePrefix,
} from '../src/client/rsc-parser.js';
import {
  discoverSeatplanActionId,
  extractSeatplanActionIdFromJs,
  extractShowtimesChunkUrls,
  FALLBACK_SEATPLAN_ACTION_ID,
  getCachedSeatplanActionId,
  invalidateSeatplanActionCache,
} from '../src/client/action-discovery.js';

describe('rsc-parser: __next_f flight extraction', () => {
  it('extracts and concatenates double-quoted and single-quoted __next_f.push chunks in order', () => {
    const chunk1 = JSON.stringify('1:{"movieList":[{"slug":"dune-part-two","name":"Dune: Part Two"}]}');
    const chunk2Inner = '2:{"sessionList":[{"Session_lngSessionId":67211,"Cinema_strID":"CCC"}]}';
    const html = `
      <!doctype html>
      <html>
        <body>
          <script>self.__next_f.push([1, ${chunk1}])</script>
          <script>self.__next_f.push([1, '${chunk2Inner.replace(/'/g, "\\'")}'])</script>
          <script>self.__next_f.push([0])</script>
        </body>
      </html>
    `;

    const chunks = extractNextFlightChunks(html);
    assert.equal(chunks.length, 2);
    assert.ok(chunks[0].includes('"movieList"'));
    assert.ok(chunks[1].includes('"sessionList"'));

    const stream = decodeNextFlightStream(html);
    const movieLists = findJsonPropertyValues<Array<{ slug: string; name: string }>>(stream, 'movieList');
    const sessionLists = findJsonPropertyValues<Array<{ Session_lngSessionId: number; Cinema_strID: string }>>(
      stream,
      'sessionList',
    );

    assert.equal(movieLists.length, 1);
    assert.equal(movieLists[0][0].slug, 'dune-part-two');
    assert.equal(sessionLists.length, 1);
    assert.equal(sessionLists[0][0].Session_lngSessionId, 67211);
    assert.equal(sessionLists[0][0].Cinema_strID, 'CCC');
  });

  it('extracts balanced JSON values containing braces inside strings', () => {
    const text = 'prefix {"title":"Movie {Special} [Edition]","nested":{"ok":true}} suffix';
    const start = text.indexOf('{');
    const extracted = extractJsonValueAt<{ title: string; nested: { ok: boolean } }>(text, start);

    assert.ok(extracted);
    assert.equal(extracted.value.title, 'Movie {Special} [Edition]');
    assert.equal(extracted.value.nested.ok, true);
    assert.equal(text.slice(extracted.endIndex), ' suffix');
  });

  it('strips Next.js RSC $D date prefixes cleanly', () => {
    assert.equal(stripRscDatePrefix('$D2026-12-04T17:20:00.000Z'), '2026-12-04T17:20:00.000Z');
    assert.equal(stripRscDatePrefix('2026-12-04T17:20:00.000Z'), '2026-12-04T17:20:00.000Z');
    assert.equal(stripRscDatePrefix(12345), undefined);
  });
});

describe('rsc-parser: text/x-component Server Action parsing', () => {
  it('parses flight rows, resolves $ref, $@ref, $id:path, $D dates, and $undefined', () => {
    const rscPayload = [
      '0:{"a":"$@1","b":"$undefined"}',
      '2:[{"strAreaCode":"ODC","areaName":"Odc","seats":["$3"]}]',
      '3:{"seatID":"S1","alias":"A1","rowID":1,"col":1,"status":0}',
      '4:{"meta":{"title":"IMAX 2D"}}',
      '1:{"success":true,"message":"OK","data":{"data":{"Session_lngSessionId":67211,"Cinema_strID":"CCC","Session_dtmRealShow":"$D2026-12-04T19:30:00.000Z","Screen_strName":"$4:meta:title","note":"$undefined"},"groupedSeatAreas":"$2","prices":[{"Cinema_strID":"CCC","AreaCat_strCode":"ODC","TType_strCode":"AD","TType_strDescription":"Adult","Price_curPrice":1800,"status":1}]}}',
    ].join('\n');

    const rows = parseRscFlightRows(rscPayload);
    assert.equal(rows.size, 5);

    const resolvedRoot = resolveRscReferences(rows.get('0'), rows) as {
      a: { success: boolean };
      b: unknown;
    };
    assert.equal(resolvedRoot.a.success, true);
    assert.equal(resolvedRoot.b, undefined);

    const parsed = parseSeatplanRscResponse(rscPayload);
    assert.equal(parsed.success, true);
    const outerData = parsed.data as Record<string, unknown>;
    const meta = outerData.data as Record<string, unknown>;
    assert.equal(meta.Session_lngSessionId, 67211);
    assert.equal(meta.Session_dtmRealShow, '2026-12-04T19:30:00.000Z');
    assert.equal(meta.Screen_strName, 'IMAX 2D');
    assert.equal(meta.note, undefined);

    const areas = outerData.groupedSeatAreas as Array<{ seats: Array<{ alias: string }> }>;
    assert.equal(areas.length, 1);
    assert.equal(areas[0].seats[0].alias, 'A1');
  });

  it('throws StaleServerActionError on missing/stale server action responses', () => {
    assert.throws(
      () => parseSeatplanRscResponse('Server action not found.'),
      StaleServerActionError,
    );

    assert.throws(
      () => parseSeatplanRscResponse('1:E{"digest":"NEXT_ACTION_NOT_FOUND","message":"Failed to find Server Action"}'),
      StaleServerActionError,
    );
  });

  it('throws on empty RSC responses and accepts direct JSON fallback', () => {
    assert.throws(() => parseSeatplanRscResponse('   '), /Empty RSC response/);

    const fallback = parseSeatplanRscResponse(
      JSON.stringify({ success: true, data: { groupedSeatAreas: [] } }),
    );
    assert.equal(fallback.success, true);
  });
});

describe('action-discovery: discoverSeatplanActionId', () => {
  it('extracts URL-encoded and literal showtimes chunk URLs from HTML', () => {
    const html = `
      <script src="/_next/static/chunks/app/(app)/movies/%5Bslug%5D/showtimes/page-abc123.js"></script>
      <script>self.__next_f.push([1,"static/chunks/app/(app)/movies/[slug]/showtimes/page-def456.js"])</script>
    `;

    const urls = extractShowtimesChunkUrls(html, 'https://www.scopecinemas.com/');
    assert.deepEqual(urls, [
      'https://www.scopecinemas.com/_next/static/chunks/app/(app)/movies/%5Bslug%5D/showtimes/page-abc123.js',
      'https://www.scopecinemas.com/_next/static/chunks/app/(app)/movies/[slug]/showtimes/page-def456.js',
    ]);
  });

  it('extracts getSeatplanAction hash from Next.js client chunk JS', () => {
    const sampleHash = '7f31394372dca8bc33eae311f76319660ebe67f9e4';
    const js = `
      "use strict";
      let e = (0, r.createServerReference)("${sampleHash}", r.callServer, void 0, r.findSourceMapURL, "getSeatplanAction");
    `;
    assert.equal(extractSeatplanActionIdFromJs(js), sampleHash);
  });

  it('discovers, caches, invalidates, and falls back when chunk fetch fails', async () => {
    invalidateSeatplanActionCache();
    assert.equal(getCachedSeatplanActionId(), null);

    const discoveredHash = 'a1b2c3d4e5f60718293a4b5c6d7e8f901234567890';
    const html = `<script src="/_next/static/chunks/app/(app)/movies/%5Bslug%5D/showtimes/page-999.js"></script>`;
    let fetchCount = 0;

    const mockFetch: typeof fetch = async () => {
      fetchCount++;
      return new Response(
        `(0,ef.createServerReference)("${discoveredHash}",ef.callServer,void 0,ef.findSourceMapURL,"getSeatplanAction")`,
        { status: 200 },
      );
    };

    const first = await discoverSeatplanActionId(html, 'https://www.scopecinemas.com', {
      fetchFn: mockFetch,
    });
    assert.equal(first, discoveredHash);
    assert.equal(getCachedSeatplanActionId(), discoveredHash);
    assert.equal(fetchCount, 1);

    // Second call uses in-memory cache without fetching again
    const second = await discoverSeatplanActionId(html, 'https://www.scopecinemas.com', {
      fetchFn: mockFetch,
    });
    assert.equal(second, discoveredHash);
    assert.equal(fetchCount, 1);

    // Invalidate and test fallback on HTTP failure
    invalidateSeatplanActionCache();
    const failingFetch: typeof fetch = async () => new Response('Not Found', { status: 404 });
    const fallback = await discoverSeatplanActionId(html, 'https://www.scopecinemas.com', {
      fetchFn: failingFetch,
    });
    assert.equal(fallback, FALLBACK_SEATPLAN_ACTION_ID);

    invalidateSeatplanActionCache();
  });
});
