#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ScopeClient } from './client/scope-client.js';
import { AvailabilityService } from './services/availability-service.js';
import { executeToolCli, registerScopeTools, SCOPE_TOOLS } from './mcp/tools.js';

export const SERVER_NAME = 'scope-cinemas-mcp';
export const SERVER_VERSION = '1.0.0';

export function createScopeMcpServer(
  service: AvailabilityService = new AvailabilityService(new ScopeClient()),
): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerScopeTools(server, service);
  return server;
}

function printCliUsage(): void {
  const toolList = SCOPE_TOOLS.map((t) => `  - ${t.name}`).join('\n');
  console.error(
    [
      'Usage:',
      '  scope-cinemas-mcp                       Start MCP server over stdio',
      '  scope-cinemas-mcp --cli <tool> [json]   Run a tool locally without an MCP host',
      '',
      'Available tools:',
      toolList,
    ].join('\n'),
  );
}

async function runCli(args: string[]): Promise<void> {
  const toolName = args[0];
  if (!toolName || toolName === '--help' || toolName === '-h') {
    printCliUsage();
    process.exitCode = toolName ? 0 : 1;
    return;
  }

  let rawArgs: unknown = {};
  if (args[1] !== undefined) {
    try {
      rawArgs = JSON.parse(args[1]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Invalid JSON arguments: ${msg}`);
      process.exitCode = 1;
      return;
    }
  }

  const service = new AvailabilityService(new ScopeClient());
  const result = await executeToolCli(service, toolName, rawArgs);
  const text = result.content
    .map((block) => ('text' in block ? block.text : JSON.stringify(block)))
    .join('\n');

  process.stdout.write(`${text}\n`);
  if (result.isError) {
    process.exitCode = 1;
  }
}

async function runStdioServer(): Promise<void> {
  const server = createScopeMcpServer();
  const transport = new StdioServerTransport();

  const shutdown = async () => {
    try {
      await server.close();
    } catch {
      // Ignore close errors during shutdown
    }
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });

  await server.connect(transport);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} listening on stdio (read-only)`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args[0] === '--cli') {
    await runCli(args.slice(1));
    return;
  }

  if (args[0] === '--help' || args[0] === '-h') {
    printCliUsage();
    return;
  }

  await runStdioServer();
}

main().catch((err) => {
  const message = err instanceof Error ? err.stack || err.message : String(err);
  console.error(`Fatal error in ${SERVER_NAME}: ${message}`);
  process.exit(1);
});
