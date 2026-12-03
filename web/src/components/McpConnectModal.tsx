import React, { useEffect, useMemo, useState } from 'react';
import {
  FALLBACK_MCP_URL,
  GITHUB_REPO_URL,
  GITHUB_SKILL_URL,
  READY_PROMPT,
  SCOPE_MCP_TOOLS,
  SKILL_MD_CONTENT,
  SYNCRAVIX_EMAIL,
  SYNCRAVIX_URL,
  WINDOWS_CONFIG_JSON,
  WINDOWS_PS_COMMANDS,
} from '../data/agents';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  GitHubIcon,
  PebbleFlowerLogo,
  SyncravixWordmark,
} from './Icons';
import type { ModalTab } from './Navbar';

interface McpConnectModalProps {
  open: boolean;
  initialTab?: ModalTab;
  onTabChange?: (tab: ModalTab) => void;
  onClose: () => void;
}

type CopyKey = 'url' | 'config' | 'prompt' | 'winPs' | 'winJson' | 'skill';

type ClientId =
  | 'antigravity'
  | 'claude-desktop'
  | 'cursor'
  | 'claude-code'
  | 'vscode'
  | 'gemini-cli'
  | 'chatgpt';

interface ClientPreset {
  id: ClientId;
  label: string;
  configTitle: string;
  copyLabel: string;
  copiedLabel: string;
  code: string;
  copyValue?: string;
  note: string;
}

type McpTestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; toolCount: number; elapsedMs: number }
  | { status: 'error'; message: string; elapsedMs?: number };

const MODAL_TABS: { id: ModalTab; label: string }[] = [
  { id: 'connect', label: '1. Connect (/mcp)' },
  { id: 'prompt', label: '2. Ready Prompt' },
  { id: 'windows', label: '3. Windows Setup' },
  { id: 'skill', label: '4. SKILL.md' },
];

function parseMcpJsonRpcResponse(rawText: string): {
  tools?: unknown[];
  error?: { message?: string };
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Empty response from /mcp');
  }

  // Handle Streamable HTTP responses returned either as JSON or SSE ("data: {...}")
  let jsonCandidate = trimmed;
  if (!trimmed.startsWith('{')) {
    const dataLines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter((line) => line && line !== '[DONE]');

    if (dataLines.length === 0) {
      throw new Error('Unexpected non-JSON response from /mcp');
    }
    jsonCandidate = dataLines[dataLines.length - 1];
  }

  const parsed = JSON.parse(jsonCandidate) as {
    result?: { tools?: unknown[] };
    error?: { message?: string };
  };

  return {
    tools: parsed.result?.tools,
    error: parsed.error,
  };
}

export const McpConnectModal: React.FC<McpConnectModalProps> = ({
  open,
  initialTab = 'connect',
  onTabChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [selectedClient, setSelectedClient] = useState<ClientId>('antigravity');
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);
  const [testState, setTestState] = useState<McpTestState>({ status: 'idle' });

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const mcpUrl = useMemo(() => {
    if (
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin !== 'null'
    ) {
      return `${window.location.origin}/mcp`;
    }
    return FALLBACK_MCP_URL;
  }, []);

  const clientPresets = useMemo<ClientPreset[]>(
    () => [
      {
        id: 'antigravity',
        label: 'Antigravity',
        configTitle: 'mcp_config.json',
        copyLabel: 'Copy JSON',
        copiedLabel: 'Copied JSON',
        code: JSON.stringify(
          {
            mcpServers: {
              'scope-cinemas': {
                serverUrl: mcpUrl,
              },
            },
          },
          null,
          2,
        ),
        note: 'Antigravity uses "serverUrl" (not "url") for remote Streamable HTTP MCP servers.',
      },
      {
        id: 'claude-desktop',
        label: 'Claude Desktop',
        configTitle: '%APPDATA%\\Claude\\claude_desktop_config.json · macOS Claude Config',
        copyLabel: 'Copy JSON',
        copiedLabel: 'Copied JSON',
        code: JSON.stringify(
          {
            mcpServers: {
              'scope-cinemas': {
                command: 'npx',
                args: ['-y', 'mcp-remote', mcpUrl],
              },
            },
          },
          null,
          2,
        ),
        note: 'Claude Desktop connects via mcp-remote. On Claude Web / Pro, open Settings → Connectors and add the /mcp URL directly.',
      },
      {
        id: 'cursor',
        label: 'Cursor',
        configTitle: '.cursor/mcp.json',
        copyLabel: 'Copy JSON',
        copiedLabel: 'Copied JSON',
        code: JSON.stringify(
          {
            mcpServers: {
              'scope-cinemas': {
                url: mcpUrl,
              },
            },
          },
          null,
          2,
        ),
        note: 'Add to .cursor/mcp.json (project) or ~/.cursor/mcp.json (global).',
      },
      {
        id: 'claude-code',
        label: 'Claude Code',
        configTitle: 'Terminal CLI',
        copyLabel: 'Copy Command',
        copiedLabel: 'Copied Command',
        code: `claude mcp add --transport http scope-cinemas ${mcpUrl}`,
        note: 'Run in your terminal to register the HTTP MCP server in Claude Code.',
      },
      {
        id: 'vscode',
        label: 'VS Code',
        configTitle: '.vscode/mcp.json',
        copyLabel: 'Copy JSON',
        copiedLabel: 'Copied JSON',
        code: JSON.stringify(
          {
            servers: {
              'scope-cinemas': {
                type: 'http',
                url: mcpUrl,
              },
            },
          },
          null,
          2,
        ),
        note: 'VS Code uses top-level "servers" with "type": "http" and "url".',
      },
      {
        id: 'gemini-cli',
        label: 'Gemini CLI',
        configTitle: '~/.gemini/settings.json',
        copyLabel: 'Copy JSON',
        copiedLabel: 'Copied JSON',
        code: JSON.stringify(
          {
            mcpServers: {
              'scope-cinemas': {
                httpUrl: mcpUrl,
              },
            },
          },
          null,
          2,
        ),
        note: 'Gemini CLI uses "httpUrl" for Streamable HTTP MCP endpoints.',
      },
      {
        id: 'chatgpt',
        label: 'ChatGPT',
        configTitle: 'ChatGPT · Developer Mode',
        copyLabel: 'Copy URL',
        copiedLabel: 'Copied URL',
        copyValue: mcpUrl,
        code: `1. Open Settings → Apps & Connectors\n2. Enable Developer Mode\n3. Click Create and paste MCP Server URL:\n   ${mcpUrl}`,
        note: 'Choose Authentication: None, save the connector, and ask about Scope Cinemas showtimes.',
      },
    ],
    [mcpUrl],
  );

  const activeClient = useMemo(
    () => clientPresets.find((c) => c.id === selectedClient) ?? clientPresets[0],
    [clientPresets, selectedClient],
  );

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const selectTab = (tab: ModalTab) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const copyText = async (text: string, key: CopyKey) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  };

  const testLiveMcp = async () => {
    setTestState({ status: 'loading' });
    const startedAt = performance.now();

    try {
      const response = await fetch(mcpUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        }),
      });

      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      const text = await response.text();

      if (!response.ok) {
        setTestState({
          status: 'error',
          message: `HTTP ${response.status} ${response.statusText || 'Error'}`,
          elapsedMs,
        });
        return;
      }

      const parsed = parseMcpJsonRpcResponse(text);
      if (parsed.error) {
        setTestState({
          status: 'error',
          message: parsed.error.message || 'JSON-RPC error from /mcp',
          elapsedMs,
        });
        return;
      }

      const toolCount = Array.isArray(parsed.tools) ? parsed.tools.length : 0;
      if (toolCount === 0) {
        setTestState({
          status: 'error',
          message: 'Endpoint responded without tools/list entries',
          elapsedMs,
        });
        return;
      }

      setTestState({
        status: 'success',
        toolCount,
        elapsedMs,
      });
    } catch (err) {
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      setTestState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Network error reaching /mcp',
        elapsedMs,
      });
    }
  };

  return (
    <div
      className="mcp-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mcp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mcp-modal-title"
      >
        <div className="mcp-modal__header">
          <div className="mcp-modal__brand">
            <PebbleFlowerLogo size={20} />
            <div>
              <h2 id="mcp-modal-title" className="mcp-modal__title">
                ScopeMCP by <SyncravixWordmark />
              </h2>
              <p className="mcp-modal__subtitle">
                Read-only Scope Cinemas (Sri Lanka) MCP server &amp; agent skill
              </p>
            </div>
          </div>

          <button
            type="button"
            className="mcp-modal__close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="mcp-modal__tabs" role="tablist" aria-label="Setup sections">
          {MODAL_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`mcp-modal__tab ${isActive ? 'mcp-modal__tab--active' : ''}`}
                onClick={() => selectTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'connect' && (
          <div className="mcp-modal__panel" role="tabpanel">
            <p className="mcp-modal__desc">
              Point Antigravity, Claude, Cursor, VS Code, Gemini CLI, or ChatGPT at this
              stateless Streamable HTTP endpoint to inspect live Scope Cinemas showtimes,
              LKR prices, and seat maps in read-only mode.
            </p>

            <div className="mcp-modal__endpoint-box">
              <div className="mcp-modal__endpoint-top">
                <div className="mcp-modal__endpoint-label">Streamable HTTP URL</div>
                <button
                  type="button"
                  className="mcp-modal__test-btn"
                  onClick={testLiveMcp}
                  disabled={testState.status === 'loading'}
                >
                  {testState.status === 'loading' ? 'Testing /mcp…' : 'Test Live /mcp'}
                </button>
              </div>
              <div className="mcp-modal__endpoint-row">
                <code className="mcp-modal__url">{mcpUrl}</code>
                <button
                  type="button"
                  className="mcp-modal__copy-btn"
                  onClick={() => copyText(mcpUrl, 'url')}
                >
                  {copiedKey === 'url' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                  <span>{copiedKey === 'url' ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
              {testState.status !== 'idle' && (
                <div
                  className={`mcp-modal__test-status ${
                    testState.status === 'success'
                      ? 'mcp-modal__test-status--ok'
                      : testState.status === 'error'
                        ? 'mcp-modal__test-status--err'
                        : ''
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {testState.status === 'loading' && 'Sending tools/list JSON-RPC probe…'}
                  {testState.status === 'success' &&
                    `Connected · ${testState.toolCount} tools ready (${testState.elapsedMs}ms)`}
                  {testState.status === 'error' &&
                    `Connection failed: ${testState.message}${
                      testState.elapsedMs ? ` (${testState.elapsedMs}ms)` : ''
                    }`}
                </div>
              )}
            </div>

            <div
              className="mcp-modal__client-pills"
              role="tablist"
              aria-label="MCP client config presets"
            >
              {clientPresets.map((client) => {
                const isSelected = client.id === activeClient.id;
                return (
                  <button
                    key={client.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`mcp-modal__client-pill ${
                      isSelected ? 'mcp-modal__client-pill--active' : ''
                    }`}
                    onClick={() => setSelectedClient(client.id)}
                  >
                    {client.label}
                  </button>
                );
              })}
            </div>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">
                  {activeClient.configTitle}
                </span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() =>
                    copyText(activeClient.copyValue ?? activeClient.code, 'config')
                  }
                >
                  {copiedKey === 'config' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>
                    {copiedKey === 'config'
                      ? activeClient.copiedLabel
                      : activeClient.copyLabel}
                  </span>
                </button>
              </div>
              <pre className="mcp-modal__pre mcp-modal__pre--wrap">
                <code>{activeClient.code}</code>
              </pre>
              <p className="mcp-modal__client-note">{activeClient.note}</p>
            </div>

            <div className="mcp-modal__tools">
              <div className="mcp-modal__tools-title">5 Read-Only Scope Cinemas Tools</div>
              <ul className="mcp-modal__tools-list">
                {SCOPE_MCP_TOOLS.map((tool) => (
                  <li key={tool.name} className="mcp-modal__tool-item">
                    <code className="mcp-modal__tool-name">{tool.name}</code>
                    <span className="mcp-modal__tool-desc">{tool.description}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'prompt' && (
          <div className="mcp-modal__panel" role="tabpanel">
            <p className="mcp-modal__desc">
              Paste this prompt into Claude, ChatGPT, or Cursor after connecting{' '}
              <code>scope-cinemas</code> so your assistant reports sold-out vs open
              screens, adjacent rows, LKR prices, and the direct booking URL.
            </p>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">
                  Ready-to-Use System / Chat Prompt
                </span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() => copyText(READY_PROMPT, 'prompt')}
                >
                  {copiedKey === 'prompt' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>{copiedKey === 'prompt' ? 'Copied Prompt' : 'Copy Prompt'}</span>
                </button>
              </div>
              <pre className="mcp-modal__pre mcp-modal__pre--wrap">
                <code>{READY_PROMPT}</code>
              </pre>
            </div>

            <div className="mcp-modal__note">
              Try asking:{' '}
              <em>
                &ldquo;Check if Zootopia at Havelock IMAX has 4 seats together tonight,
                show what&apos;s sold out vs open, and give me the Scope booking link.&rdquo;
              </em>
            </div>
          </div>
        )}

        {activeTab === 'windows' && (
          <div className="mcp-modal__panel" role="tabpanel">
            <p className="mcp-modal__desc">
              Run ScopeMCP locally on Windows over stdio. Requires{' '}
              <strong>Node.js 20+</strong> and <strong>Git</strong> (installable via{' '}
              <code>winget install OpenJS.NodeJS.LTS Git.Git</code>).
            </p>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">
                  1. Windows PowerShell Setup
                </span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() => copyText(WINDOWS_PS_COMMANDS, 'winPs')}
                >
                  {copiedKey === 'winPs' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>
                    {copiedKey === 'winPs' ? 'Copied PowerShell' : 'Copy PowerShell'}
                  </span>
                </button>
              </div>
              <pre className="mcp-modal__pre">
                <code>{WINDOWS_PS_COMMANDS}</code>
              </pre>
            </div>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">
                  2. %APPDATA%\Claude\claude_desktop_config.json / mcp_config.json
                </span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() => copyText(WINDOWS_CONFIG_JSON, 'winJson')}
                >
                  {copiedKey === 'winJson' ? (
                    <CheckIcon size={13} />
                  ) : (
                    <CopyIcon size={13} />
                  )}
                  <span>
                    {copiedKey === 'winJson' ? 'Copied Windows JSON' : 'Copy Windows JSON'}
                  </span>
                </button>
              </div>
              <pre className="mcp-modal__pre">
                <code>{WINDOWS_CONFIG_JSON}</code>
              </pre>
            </div>
          </div>
        )}

        {activeTab === 'skill' && (
          <div className="mcp-modal__panel" role="tabpanel">
            <p className="mcp-modal__desc">
              Drop <code>SKILL.md</code> into your agent&apos;s skills folder or link it
              so AI coding and chat assistants follow the read-only Scope Cinemas tool
              workflow automatically.
            </p>

            <div className="mcp-modal__skill-actions">
              <button
                type="button"
                className="mcp-modal__copy-btn"
                onClick={() => copyText(SKILL_MD_CONTENT, 'skill')}
              >
                {copiedKey === 'skill' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                <span>{copiedKey === 'skill' ? 'Copied SKILL.md' : 'Copy SKILL.md'}</span>
              </button>

              <a
                href="/SKILL.md"
                download="SKILL.md"
                className="mcp-modal__action-link"
              >
                Download SKILL.md ↓
              </a>

              <a
                href={GITHUB_SKILL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mcp-modal__action-link"
              >
                <GitHubIcon size={13} />
                <span>View on GitHub ↗</span>
              </a>
            </div>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">SKILL.md Preview</span>
                <span className="mcp-modal__muted-tag">/SKILL.md</span>
              </div>
              <pre className="mcp-modal__pre mcp-modal__pre--scroll">
                <code>{SKILL_MD_CONTENT}</code>
              </pre>
            </div>
          </div>
        )}

        <div className="mcp-modal__footer">
          <div className="mcp-modal__footer-brand">
            <span>Built by</span>{' '}
            <a
              href={SYNCRAVIX_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mcp-modal__footer-syncravix"
            >
              <SyncravixWordmark />
            </a>
            <span aria-hidden="true">·</span>
            <span>AI assistants for repetitive work</span>
            <span aria-hidden="true">·</span>
            <a href={`mailto:${SYNCRAVIX_EMAIL}`} className="mcp-modal__footer-link">
              {SYNCRAVIX_EMAIL}
            </a>
          </div>
          <div className="mcp-modal__footer-links">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mcp-modal__footer-link"
            >
              <GitHubIcon size={14} />
              <span>cc1-a/scope-cinemas-mcp ↗</span>
            </a>
            <a
              href={GITHUB_SKILL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mcp-modal__footer-link"
            >
              <span>SKILL.md on GitHub ↗</span>
            </a>
            <a
              href="/SKILL.md"
              download="SKILL.md"
              className="mcp-modal__footer-link"
            >
              <span>Download SKILL.md</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
