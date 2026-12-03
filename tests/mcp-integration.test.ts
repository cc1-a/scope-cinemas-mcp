import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import readline from 'node:readline';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');
const DIST_INDEX = resolve(PROJECT_ROOT, 'dist/index.js');

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number | string | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
  method?: string;
  params?: unknown;
}

class StdioMcpHarness {
  private child: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (msg: JsonRpcResponse) => void; reject: (err: Error) => void }
  >();
  public stderrLogs: string[] = [];
  public nonJsonStdoutLines: string[] = [];

  constructor() {
    this.child = spawn(process.execPath, [DIST_INDEX], {
      cwd: PROJECT_ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const rl = readline.createInterface({ input: this.child.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const msg = JSON.parse(trimmed) as JsonRpcResponse;
        if (msg.id !== undefined && msg.id !== null) {
          const id = Number(msg.id);
          const waiter = this.pending.get(id);
          if (waiter) {
            this.pending.delete(id);
            waiter.resolve(msg);
          }
        }
      } catch {
        this.nonJsonStdoutLines.push(trimmed);
      }
    });

    this.child.stderr.on('data', (chunk: Buffer) => {
      this.stderrLogs.push(chunk.toString('utf8'));
    });

    this.child.on('exit', (code, signal) => {
      for (const [id, waiter] of this.pending.entries()) {
        this.pending.delete(id);
        waiter.reject(
          new Error(`MCP server exited early (code=${code}, signal=${signal}) before responding to id=${id}`),
        );
      }
    });
  }

  sendNotification(method: string, params: Record<string, unknown> = {}): void {
    const payload = JSON.stringify({ jsonrpc: '2.0', method, params });
    this.child.stdin.write(`${payload}\n`);
  }

  request(method: string, params: Record<string, unknown> = {}, timeoutMs = 45_000): Promise<JsonRpcResponse> {
    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });

    return new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectPromise(new Error(`Timed out after ${timeoutMs}ms waiting for ${method} (id=${id})`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolvePromise(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          rejectPromise(err);
        },
      });

      this.child.stdin.write(`${payload}\n`);
    });
  }

  async close(): Promise<void> {
    if (this.child.exitCode !== null || this.child.killed) {
      return;
    }
    await new Promise<void>((resolveClose) => {
      const killTimer = setTimeout(() => {
        this.child.kill('SIGKILL');
        resolveClose();
      }, 2000);

      this.child.once('exit', () => {
        clearTimeout(killTimer);
        resolveClose();
      });

      this.child.stdin.end();
      this.child.kill('SIGTERM');
    });
  }
}

function parseToolJson<T = Record<string, unknown>>(response: JsonRpcResponse): {
  isError: boolean;
  data: T;
} {
  assert.equal(response.error, undefined, `Unexpected JSON-RPC error: ${JSON.stringify(response.error)}`);
  const result = response.result as {
    isError?: boolean;
    content: Array<{ type: string; text?: string }>;
  };
  assert.ok(Array.isArray(result.content) && result.content.length > 0, 'Tool result must have content');
  const textBlock = result.content.find((c) => c.type === 'text' && typeof c.text === 'string');
  assert.ok(textBlock?.text, 'Tool result must include a text content block');
  return {
    isError: result.isError === true,
    data: JSON.parse(textBlock.text) as T,
  };
}

describe('mcp-integration: built dist/index.js over stdio JSON-RPC & live read-only Scope smoke test', () => {
  it('verifies built artifacts exist and contain no reservation/payment action calls', () => {
    assert.ok(existsSync(DIST_INDEX), `Expected built server at ${DIST_INDEX}`);
    const clientCode = readFileSync(resolve(PROJECT_ROOT, 'dist/client/scope-client.js'), 'utf8');
    assert.equal(clientCode.includes('addSeatsAction'), false);
    assert.equal(clientCode.includes('addConcessionsAction'), false);
    assert.equal(clientCode.includes('/payment/'), false);
  });

  it(
    'performs MCP initialize, tools/list (all 5 read-only tools), and live read-only tools/call smoke checks',
    { timeout: 120_000 },
    async () => {
      const mcp = new StdioMcpHarness();

      try {
        // 1. initialize
        const initRes = await mcp.request('initialize', {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'scope-verifier', version: '1.0.0' },
        });
        assert.equal(initRes.error, undefined);
        const initResult = initRes.result as {
          serverInfo: { name: string; version: string };
          capabilities: { tools?: unknown };
        };
        assert.equal(initResult.serverInfo.name, 'scope-cinemas-mcp');
        assert.ok(initResult.capabilities.tools, 'Server must advertise tools capability');

        mcp.sendNotification('notifications/initialized');

        // 2. tools/list
        const listRes = await mcp.request('tools/list', {});
        assert.equal(listRes.error, undefined);
        const toolsList = (
          listRes.result as {
            tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }>;
          }
        ).tools;

        const expectedTools = [
          'list_movies',
          'get_movie_showtimes',
          'check_showtime_seats',
          'check_movie_availability',
          'find_available_shows',
        ];
        const actualNames = toolsList.map((t) => t.name).sort();
        assert.deepEqual(actualNames, [...expectedTools].sort());

        for (const tool of toolsList) {
          assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} must have readOnlyHint=true`);
          assert.equal(tool.annotations?.destructiveHint, false, `${tool.name} must have destructiveHint=false`);
        }

        // 3. Live read-only smoke test: list_movies (Now Showing)
        const moviesCall = await mcp.request('tools/call', {
          name: 'list_movies',
          arguments: { status: 'now_showing' },
        });
        const moviesParsed = parseToolJson<{
          total: number;
          movies: Array<{
            title: string;
            slug: string;
            ticketing_open: boolean;
            showtimes_url: string;
            booking_url: string;
          }>;
          readOnlyNote: string;
        }>(moviesCall);

        assert.equal(moviesParsed.isError, false);
        assert.ok(moviesParsed.data.total > 0, 'Expected at least 1 Now Showing movie on scopecinemas.com');
        assert.ok(moviesParsed.data.readOnlyNote.toLowerCase().includes('read-only'));

        for (const movie of moviesParsed.data.movies) {
          assert.ok(movie.slug.length > 0);
          assert.equal(movie.booking_url, `https://www.scopecinemas.com/movies/${movie.slug}/showtimes`);
          assert.equal(movie.showtimes_url, `https://www.scopecinemas.com/movies/${movie.slug}/showtimes`);
        }

        // 4. Pick a Now Showing movie with active open showtimes
        const candidateMovies = [
          ...moviesParsed.data.movies.filter((m) => m.ticketing_open),
          ...moviesParsed.data.movies.filter((m) => !m.ticketing_open),
        ].slice(0, 5);

        let activeSlug: string | null = null;
        let activeSession: {
          session_id: number;
          cinema_id: string;
          booking_url: string;
          selectionInstructions: string;
        } | null = null;

        for (const candidate of candidateMovies) {
          const showtimesCall = await mcp.request('tools/call', {
            name: 'get_movie_showtimes',
            arguments: { slug_or_query: candidate.slug },
          });
          const showtimesParsed = parseToolJson<{
            movie: { slug: string; booking_url: string };
            open_sessions: number;
            grouped_by_date: Array<{
              date: string;
              cinemas: Array<{
                cinema_id: string;
                theater_name: string;
                experiences: Array<{
                  experience_name: string;
                  sessions: Array<{
                    session_id: number;
                    cinema_id: string;
                    status: boolean;
                    booking_url: string;
                    selectionInstructions: string;
                  }>;
                }>;
              }>;
            }>;
            booking_url: string;
          }>(showtimesCall);

          assert.equal(showtimesParsed.isError, false);
          assert.equal(
            showtimesParsed.data.booking_url,
            `https://www.scopecinemas.com/movies/${candidate.slug}/showtimes`,
          );

          for (const dateGroup of showtimesParsed.data.grouped_by_date) {
            for (const cinemaGroup of dateGroup.cinemas) {
              for (const expGroup of cinemaGroup.experiences) {
                const open = expGroup.sessions.find((s) => s.status);
                if (open) {
                  activeSlug = candidate.slug;
                  activeSession = open;
                  break;
                }
              }
              if (activeSession) break;
            }
            if (activeSession) break;
          }
          if (activeSession) break;
        }

        assert.ok(activeSlug && activeSession, 'Expected at least 1 active open showtime across Now Showing movies');
        assert.equal(
          activeSession.booking_url,
          `https://www.scopecinemas.com/movies/${activeSlug}/showtimes`,
        );
        assert.ok(
          activeSession.selectionInstructions.includes(activeSession.booking_url),
          'get_movie_showtimes session selectionInstructions must include booking_url',
        );

        // 5. Inspect live seat plan via check_showtime_seats (read-only)
        const seatCall = await mcp.request('tools/call', {
          name: 'check_showtime_seats',
          arguments: {
            slug: activeSlug,
            session_id: activeSession.session_id,
            cinema_id: activeSession.cinema_id,
            min_adjacent_seats: 2,
          },
        });
        const seatParsed = parseToolJson<{
          slug: string;
          session_id: number;
          cinema_id: string;
          availability_status: 'SOLD_OUT' | 'LIMITED' | 'AVAILABLE';
          is_sold_out: boolean;
          available_seats: number;
          occupied_seats: number;
          unavailable_seats: number;
          total_seats: number;
          consecutive_seats: {
            min_requested: number;
            max_consecutive_seats: number;
            has_adjacent_seats: boolean;
            adjacent_blocks: Array<unknown>;
          };
          areas: Array<{
            area_code: string;
            area_name: string;
            available_seats: number;
            total_seats: number;
            adult_price_lkr: number | null;
          }>;
          booking_url: string;
          selectionInstructions: string;
          readOnlyNote: string;
        }>(seatCall);

        assert.equal(seatParsed.isError, false);
        assert.equal(seatParsed.data.slug, activeSlug);
        assert.equal(seatParsed.data.session_id, activeSession.session_id);
        assert.equal(seatParsed.data.cinema_id, activeSession.cinema_id);
        assert.ok(seatParsed.data.total_seats > 0, 'Live seat plan should report > 0 total seats');
        assert.equal(
          seatParsed.data.available_seats +
            seatParsed.data.occupied_seats +
            seatParsed.data.unavailable_seats,
          seatParsed.data.total_seats,
        );
        assert.equal(seatParsed.data.is_sold_out, seatParsed.data.available_seats === 0);
        assert.ok(seatParsed.data.areas.length > 0, 'Expected at least 1 seat area');
        assert.equal(
          seatParsed.data.booking_url,
          `https://www.scopecinemas.com/movies/${activeSlug}/showtimes`,
        );
        assert.ok(
          seatParsed.data.selectionInstructions.includes(seatParsed.data.booking_url),
          'check_showtime_seats selectionInstructions must include booking_url',
        );

        // 6. Verify check_movie_availability & find_available_shows over MCP tools/call
        const availCall = await mcp.request('tools/call', {
          name: 'check_movie_availability',
          arguments: {
            slug_or_query: activeSlug,
            max_sessions_to_check: 2,
          },
        });
        const availParsed = parseToolJson<{
          booking_url: string;
          summary: { sessions_checked: number };
          sessions: Array<{ booking_url: string; selectionInstructions: string }>;
        }>(availCall);

        assert.equal(availParsed.isError, false);
        assert.equal(
          availParsed.data.booking_url,
          `https://www.scopecinemas.com/movies/${activeSlug}/showtimes`,
        );
        assert.ok(availParsed.data.summary.sessions_checked >= 1);
        for (const s of availParsed.data.sessions) {
          assert.equal(s.booking_url, `https://www.scopecinemas.com/movies/${activeSlug}/showtimes`);
          assert.ok(s.selectionInstructions.length > 0);
        }

        const findCall = await mcp.request('tools/call', {
          name: 'find_available_shows',
          arguments: {
            movie_query: activeSlug,
            max_movies: 1,
            max_sessions_per_movie: 1,
          },
        });
        const findParsed = parseToolJson<{
          summary: { movies_evaluated: number; sessions_checked: number };
          shows: Array<{ booking_url: string; selectionInstructions: string }>;
        }>(findCall);
        assert.equal(findParsed.isError, false);
        assert.ok(findParsed.data.summary.movies_evaluated >= 1);
        for (const show of findParsed.data.shows) {
          assert.match(show.booking_url, /^https:\/\/www\.scopecinemas\.com\/movies\/[^/]+\/showtimes$/);
          assert.ok(show.selectionInstructions.length > 0);
        }

        // 7. Error handling check: unmatched movie query returns isError=true without crashing stdio server
        const badCall = await mcp.request('tools/call', {
          name: 'get_movie_showtimes',
          arguments: { slug_or_query: 'Nonexistent Movie XYZ 999999' },
        });
        const badParsed = parseToolJson<{ error: string }>(badCall);
        assert.equal(badParsed.isError, true);
        assert.ok(badParsed.data.error.length > 0);

        // 8. Ensure stdout stayed 100% pure JSON-RPC (no stray console logs)
        assert.deepEqual(
          mcp.nonJsonStdoutLines,
          [],
          `Unexpected non-JSON stdout lines: ${mcp.nonJsonStdoutLines.join('\n')}`,
        );
      } finally {
        await mcp.close();
      }
    },
  );

  it('supports --cli mode for quick local invocation', { timeout: 45_000 }, async () => {
    const output = await new Promise<{ code: number | null; stdout: string; stderr: string }>(
      (resolveProc, rejectProc) => {
        const child = spawn(
          process.execPath,
          [DIST_INDEX, '--cli', 'list_movies', '{"status":"now_showing"}'],
          { cwd: PROJECT_ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
        );
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d: Buffer) => {
          stdout += d.toString('utf8');
        });
        child.stderr.on('data', (d: Buffer) => {
          stderr += d.toString('utf8');
        });
        child.on('error', rejectProc);
        child.on('exit', (code) => resolveProc({ code, stdout, stderr }));
      },
    );

    assert.equal(output.code, 0, `CLI exited with ${output.code}, stderr=${output.stderr}`);
    const parsed = JSON.parse(output.stdout) as { total: number; movies: Array<{ booking_url: string }> };
    assert.ok(parsed.total > 0);
    assert.match(parsed.movies[0].booking_url, /^https:\/\/www\.scopecinemas\.com\/movies\/[^/]+\/showtimes$/);
  });
});
