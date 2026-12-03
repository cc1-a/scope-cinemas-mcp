import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import handler, { SERVER_NAME, SERVER_VERSION } from '../api/mcp.js';

const EXPECTED_TOOLS = [
  'list_movies',
  'get_movie_showtimes',
  'check_showtime_seats',
  'check_movie_availability',
  'find_available_shows',
];

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number | string | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function assertCorsHeaders(headers: Headers): void {
  assert.equal(headers.get('access-control-allow-origin'), '*');
  const allowMethods = headers.get('access-control-allow-methods') ?? '';
  for (const method of ['GET', 'POST', 'DELETE', 'OPTIONS']) {
    assert.ok(allowMethods.includes(method), `Expected ${method} in Access-Control-Allow-Methods: ${allowMethods}`);
  }
  const allowHeaders = (headers.get('access-control-allow-headers') ?? '').toLowerCase();
  for (const header of ['content-type', 'accept', 'authorization', 'mcp-session-id']) {
    assert.ok(allowHeaders.includes(header), `Expected ${header} in Access-Control-Allow-Headers: ${allowHeaders}`);
  }
}

async function postMcp(
  baseUrl: string,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; headers: Headers; json: JsonRpcResponse | null; raw: string }> {
  const response = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  const json = raw.trim().length > 0 ? (JSON.parse(raw) as JsonRpcResponse) : null;
  return { status: response.status, headers: response.headers, json, raw };
}

describe('api/mcp: stateless Vercel Streamable HTTP endpoint', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    server = http.createServer((req, res) => {
      void handler(req, res);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('handles OPTIONS /mcp preflight with 204 and CORS headers', async () => {
    const res = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assertCorsHeaders(res.headers);
  });

  it('handles plain browser GET /mcp (Accept: text/html) with JSON info payload', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    assert.equal(res.status, 200);
    assertCorsHeaders(res.headers);
    assert.ok((res.headers.get('content-type') ?? '').includes('application/json'));

    const payload = (await res.json()) as {
      name: string;
      version: string;
      endpoint: string;
      readOnly: boolean;
      tools: Array<{ name: string; title?: string; description?: string }>;
    };

    assert.equal(payload.name, SERVER_NAME);
    assert.equal(payload.version, SERVER_VERSION);
    assert.equal(payload.endpoint, '/mcp');
    assert.equal(payload.readOnly, true);
    assert.deepEqual(
      payload.tools.map((t) => t.name).sort(),
      [...EXPECTED_TOOLS].sort(),
    );
  });

  it('returns 405 for GET /mcp with Accept: text/event-stream on stateless endpoint', async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
    });
    assert.equal(res.status, 405);
    assertCorsHeaders(res.headers);
  });

  it(
    'handles POST /mcp initialize, notifications/initialized, tools/list, and live list_movies call',
    { timeout: 60_000 },
    async () => {
      // 1. initialize
      const initRes = await postMcp(baseUrl, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'mcp-http-test', version: '1.0.0' },
        },
      });
      assert.equal(initRes.status, 200);
      assertCorsHeaders(initRes.headers);
      assert.ok((initRes.headers.get('content-type') ?? '').includes('application/json'));
      assert.equal(initRes.json?.error, undefined);

      const initResult = initRes.json?.result as {
        protocolVersion: string;
        serverInfo: { name: string; version: string };
        capabilities: { tools?: unknown };
      };
      assert.equal(initResult.serverInfo.name, SERVER_NAME);
      assert.equal(initResult.serverInfo.version, SERVER_VERSION);
      assert.ok(initResult.capabilities.tools, 'Server must advertise tools capability');

      // 2. notifications/initialized -> 202
      const notifRes = await postMcp(
        baseUrl,
        {
          jsonrpc: '2.0',
          method: 'notifications/initialized',
          params: {},
        },
        { 'Mcp-Protocol-Version': initResult.protocolVersion },
      );
      assert.equal(notifRes.status, 202);
      assertCorsHeaders(notifRes.headers);

      // 3. tools/list -> all 5 read-only tools
      const listRes = await postMcp(
        baseUrl,
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        },
        { 'Mcp-Protocol-Version': initResult.protocolVersion },
      );
      assert.equal(listRes.status, 200);
      assertCorsHeaders(listRes.headers);
      assert.equal(listRes.json?.error, undefined);

      const tools = (
        listRes.json?.result as {
          tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }>;
        }
      ).tools;
      assert.deepEqual(
        tools.map((t) => t.name).sort(),
        [...EXPECTED_TOOLS].sort(),
      );
      for (const tool of tools) {
        assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} must be readOnlyHint=true`);
        assert.equal(tool.annotations?.destructiveHint, false, `${tool.name} must be destructiveHint=false`);
      }

      // 4. Live read-only tools/call for list_movies
      const callRes = await postMcp(
        baseUrl,
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'list_movies',
            arguments: { status: 'now_showing' },
          },
        },
        { 'Mcp-Protocol-Version': initResult.protocolVersion },
      );
      assert.equal(callRes.status, 200);
      assertCorsHeaders(callRes.headers);
      assert.equal(callRes.json?.error, undefined);

      const toolResult = callRes.json?.result as {
        isError?: boolean;
        content: Array<{ type: string; text?: string }>;
      };
      assert.notEqual(toolResult.isError, true);
      const textBlock = toolResult.content.find((c) => c.type === 'text' && typeof c.text === 'string');
      assert.ok(textBlock?.text, 'Expected text content block from list_movies');

      const data = JSON.parse(textBlock.text) as {
        total: number;
        movies: Array<{ title: string; slug: string; booking_url: string }>;
        readOnlyNote: string;
      };
      assert.ok(data.total > 0, 'Expected at least 1 Now Showing movie from scopecinemas.com');
      assert.ok(data.movies.length > 0);
      assert.ok(data.readOnlyNote.toLowerCase().includes('read-only'));
    },
  );

  it('connects cleanly via official SDK StreamableHTTPClientTransport and lists/calls tools', { timeout: 60_000 }, async () => {
    const client = new Client({ name: 'sdk-http-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));

    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((t) => t.name).sort(),
        [...EXPECTED_TOOLS].sort(),
      );

      // Should hit warm module-level cache on AvailabilityService
      const result = await client.callTool({
        name: 'list_movies',
        arguments: { status: 'now_showing' },
      });
      assert.notEqual(result.isError, true);
      const content = result.content as Array<{ type: string; text?: string }>;
      const textBlock = content.find((c) => c.type === 'text' && typeof c.text === 'string');
      assert.ok(textBlock?.text);
      const parsed = JSON.parse(textBlock.text) as { total: number };
      assert.ok(parsed.total > 0);
    } finally {
      await client.close();
    }
  });

  it('supports pre-parsed req.body (Vercel @vercel/node runtime behavior)', async () => {
    const bodyServer = http.createServer((req: IncomingMessage & { body?: unknown }, res: ServerResponse) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (raw.length > 0) {
          req.body = JSON.parse(raw);
        }
        void handler(req, res);
      });
    });

    await new Promise<void>((resolve) => bodyServer.listen(0, '127.0.0.1', () => resolve()));
    const address = bodyServer.address() as AddressInfo;
    const bodyUrl = `http://127.0.0.1:${address.port}`;

    try {
      const res = await postMcp(bodyUrl, {
        jsonrpc: '2.0',
        id: 99,
        method: 'tools/list',
        params: {},
      });
      assert.equal(res.status, 200);
      assert.equal(res.json?.error, undefined);
      const tools = (res.json?.result as { tools: Array<{ name: string }> }).tools;
      assert.equal(tools.length, 5);
    } finally {
      await new Promise<void>((resolve, reject) => bodyServer.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('returns 200 OK (no 406) for Accept: application/json, Accept: */*, missing Accept, and stale Mcp-Session-Id', async () => {
    const toolsListPayload = {
      jsonrpc: '2.0',
      id: 101,
      method: 'tools/list',
      params: {},
    };

    // 1. Accept: application/json
    const jsonOnlyRes = await postMcp(baseUrl, toolsListPayload, {
      Accept: 'application/json',
    });
    assert.equal(jsonOnlyRes.status, 200);
    assertCorsHeaders(jsonOnlyRes.headers);
    assert.equal(jsonOnlyRes.json?.error, undefined);
    assert.equal((jsonOnlyRes.json?.result as { tools: unknown[] }).tools.length, 5);

    // 2. Accept: */*
    const wildcardRes = await postMcp(baseUrl, toolsListPayload, {
      Accept: '*/*',
    });
    assert.equal(wildcardRes.status, 200);
    assertCorsHeaders(wildcardRes.headers);
    assert.equal(wildcardRes.json?.error, undefined);
    assert.equal((wildcardRes.json?.result as { tools: unknown[] }).tools.length, 5);

    // 3. Stale Mcp-Session-Id header
    const staleSessionRes = await postMcp(baseUrl, toolsListPayload, {
      'Mcp-Session-Id': 'stale-serverless-session-id-9999',
    });
    assert.equal(staleSessionRes.status, 200);
    assertCorsHeaders(staleSessionRes.headers);
    assert.equal(staleSessionRes.json?.error, undefined);
    assert.equal((staleSessionRes.json?.result as { tools: unknown[] }).tools.length, 5);

    // 4. Truly omitted Accept header (Node fetch injects */*, so use http.request)
    const targetUrl = new URL(`${baseUrl}/mcp`);
    const bodyString = JSON.stringify(toolsListPayload);
    const noAcceptRes = await new Promise<{ status: number; raw: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: targetUrl.hostname,
          port: Number(targetUrl.port),
          path: targetUrl.pathname,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyString),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            resolve({
              status: res.statusCode ?? 0,
              raw: Buffer.concat(chunks).toString('utf8'),
            });
          });
        },
      );
      req.on('error', reject);
      req.write(bodyString);
      req.end();
    });

    assert.equal(noAcceptRes.status, 200);
    const parsedNoAccept = JSON.parse(noAcceptRes.raw) as JsonRpcResponse;
    assert.equal(parsedNoAccept.error, undefined);
    assert.equal((parsedNoAccept.result as { tools: unknown[] }).tools.length, 5);
  });

  it('returns helpful Now Showing error for unmatched single-word/slug-like movie queries', { timeout: 60_000 }, async () => {
    const res = await postMcp(baseUrl, {
      jsonrpc: '2.0',
      id: 102,
      method: 'tools/call',
      params: {
        name: 'get_movie_showtimes',
        arguments: { slug_or_query: 'nonexistent-slug-99999' },
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.error, undefined);
    const toolResult = res.json?.result as {
      isError?: boolean;
      content: Array<{ type: string; text?: string }>;
    };
    assert.equal(toolResult.isError, true);
    const textBlock = toolResult.content.find((c) => c.type === 'text' && typeof c.text === 'string');
    assert.ok(textBlock?.text);
    const errPayload = JSON.parse(textBlock.text) as { error: string };
    assert.ok(errPayload.error.includes('not currently screening at Scope Cinemas'));
    assert.ok(errPayload.error.includes('Currently showing:'));
  });
});
