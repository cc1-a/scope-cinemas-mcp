import React, { useEffect, useMemo, useState } from 'react';
import {
  FALLBACK_MCP_URL,
  GITHUB_REPO_URL,
  GITHUB_SKILL_URL,
  READY_PROMPT,
  SCOPE_MCP_TOOLS,
  SKILL_MD_CONTENT,
  WINDOWS_CONFIG_JSON,
  WINDOWS_PS_COMMANDS,
} from '../data/agents';
import { CheckIcon, CloseIcon, CopyIcon, GitHubIcon, PebbleFlowerLogo } from './Icons';
import type { ModalTab } from './Navbar';

interface McpConnectModalProps {
  open: boolean;
  initialTab?: ModalTab;
  onTabChange?: (tab: ModalTab) => void;
  onClose: () => void;
}

type CopyKey = 'url' | 'config' | 'prompt' | 'winPs' | 'winJson' | 'skill';

const MODAL_TABS: { id: ModalTab; label: string }[] = [
  { id: 'connect', label: '1. Connect (/mcp)' },
  { id: 'prompt', label: '2. Ready Prompt' },
  { id: 'windows', label: '3. Windows Setup' },
  { id: 'skill', label: '4. SKILL.md' },
];

export const McpConnectModal: React.FC<McpConnectModalProps> = ({
  open,
  initialTab = 'connect',
  onTabChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);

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

  const configSnippet = useMemo(
    () =>
      JSON.stringify(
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
    [mcpUrl],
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
                ScopeMCP — Seat-Checker Setup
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
              Point Claude, ChatGPT, Cursor, or Antigravity at this deployment&apos;s
              stateless Streamable HTTP MCP endpoint to inspect movies, showtimes, LKR
              pricing, and live seat maps in read-only mode.
            </p>

            <div className="mcp-modal__endpoint-box">
              <div className="mcp-modal__endpoint-label">Streamable HTTP URL</div>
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
            </div>

            <div className="mcp-modal__config-box">
              <div className="mcp-modal__config-top">
                <span className="mcp-modal__endpoint-label">Client MCP Config</span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() => copyText(configSnippet, 'config')}
                >
                  {copiedKey === 'config' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>{copiedKey === 'config' ? 'Copied JSON' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="mcp-modal__pre">
                <code>{configSnippet}</code>
              </pre>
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
                <span className="mcp-modal__endpoint-label">Ready-to-Use System / Chat Prompt</span>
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
              Try asking: <em>&ldquo;Check if Zootopia at Havelock IMAX has 4 seats together tonight, show what&apos;s sold out vs open, and give me the Scope booking link.&rdquo;</em>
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
                <span className="mcp-modal__endpoint-label">1. Windows PowerShell Setup</span>
                <button
                  type="button"
                  className="mcp-modal__copy-inline"
                  onClick={() => copyText(WINDOWS_PS_COMMANDS, 'winPs')}
                >
                  {copiedKey === 'winPs' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>{copiedKey === 'winPs' ? 'Copied PowerShell' : 'Copy PowerShell'}</span>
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
                  {copiedKey === 'winJson' ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                  <span>{copiedKey === 'winJson' ? 'Copied Windows JSON' : 'Copy Windows JSON'}</span>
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
  );
};
