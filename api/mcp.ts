import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ScopeClient } from '../src/client/scope-client.js';
import { registerScopeTools, SCOPE_TOOLS } from '../src/mcp/tools.js';
import { AvailabilityService } from '../src/services/availability-service.js';

export const SERVER_NAME = 'scope-cinemas-mcp';
export const SERVER_VERSION = '1.0.0';

type IncomingRequest = IncomingMessage & { body?: unknown };

// Keep a module-level AvailabilityService for TTL caching across warm Vercel invocations.
const sharedAvailabilityService = new AvailabilityService(new ScopeClient());

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version',
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(body);
}

function getHeader(req: IncomingMessage, name: string): string {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  return value ?? '';
}

function createServer(service: AvailabilityService = sharedAvailabilityService): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });
  registerScopeTools(server, service);
  return server;
}

function readPreparsedBody(req: IncomingRequest): { ok: true; body: unknown } | { ok: false } {
  try {
    const raw = req.body;
    if (raw === undefined) {
      return { ok: true, body: undefined };
    }
    if (typeof raw === 'string') {
      if (raw.trim().length === 0) {
        return { ok: true, body: undefined };
      }
      return { ok: true, body: JSON.parse(raw) };
    }
    if (Buffer.isBuffer(raw)) {
      const text = raw.toString('utf8');
      if (text.trim().length === 0) {
        return { ok: true, body: undefined };
      }
      return { ok: true, body: JSON.parse(text) };
    }
    return { ok: true, body: raw };
  } catch {
    return { ok: false };
  }
}

export function createMcpHttpHandler(
  service: AvailabilityService = sharedAvailabilityService,
): (req: IncomingRequest, res: ServerResponse) => Promise<void> {
  return async function mcpHttpHandler(req: IncomingRequest, res: ServerResponse): Promise<void> {
    setCorsHeaders(res);

    const method = (req.method ?? 'GET').toUpperCase();

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === 'GET') {
      const acceptHeader = getHeader(req, 'accept').toLowerCase();
      const wantsEventStream = acceptHeader.includes('text/event-stream');

      if (!wantsEventStream) {
        sendJson(res, 200, {
          name: SERVER_NAME,
          version: SERVER_VERSION,
          description:
            'Read-only Scope Cinemas (Sri Lanka) MCP server over stateless Streamable HTTP.',
          endpoint: '/mcp',
          transport: 'streamable-http',
          stateless: true,
          readOnly: true,
          tools: SCOPE_TOOLS.map((tool) => ({
            name: tool.name,
            title: tool.title,
            description: tool.description,
          })),
        });
        return;
      }

      // Stateless serverless deployment does not keep persistent GET SSE streams open.
      res.setHeader('Allow', 'POST, DELETE, OPTIONS');
      sendJson(res, 405, {
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Method not allowed: stateless MCP endpoint does not offer GET SSE streams.',
        },
        id: null,
      });
      return;
    }

    if (method !== 'POST' && method !== 'DELETE') {
      res.setHeader('Allow', 'GET, POST, DELETE, OPTIONS');
      sendJson(res, 405, {
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Method not allowed.',
        },
        id: null,
      });
      return;
    }

    let parsedBody: unknown = undefined;
    if (method === 'POST') {
      const parsed = readPreparsedBody(req);
      if (!parsed.ok) {
        sendJson(res, 400, {
          jsonrpc: '2.0',
          error: {
            code: -32700,
            message: 'Parse error: Invalid JSON',
          },
          id: null,
        });
        return;
      }
      parsedBody = parsed.body;
    }

    // Normalize Accept header and strip stale session IDs for stateless Streamable HTTP compatibility.
    const rawAccept = getHeader(req, 'accept');
    const acceptLower = rawAccept.toLowerCase();
    if (!acceptLower.includes('application/json') || !acceptLower.includes('text/event-stream')) {
      req.headers.accept = 'application/json, text/event-stream';
    } else if (rawAccept !== acceptLower) {
      req.headers.accept = acceptLower;
    }
    delete req.headers['mcp-session-id'];

    const server = createServer(service);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    const cleanup = () => {
      void transport.close().catch(() => {});
      void server.close().catch(() => {});
    };

    res.on('close', cleanup);

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } catch (err) {
      console.error('Error handling MCP HTTP request:', err);
      if (!res.headersSent) {
        sendJson(res, 500, {
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    } finally {
      res.off('close', cleanup);
      await transport.close().catch(() => {});
      await server.close().catch(() => {});
    }
  };
}

const handler = createMcpHttpHandler();
export default handler;
