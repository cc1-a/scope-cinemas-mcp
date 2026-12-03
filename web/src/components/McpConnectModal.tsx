import React, { useEffect, useMemo, useState } from 'react';
import { SCOPE_MCP_TOOLS } from '../data/agents';
import { CheckIcon, CloseIcon, CopyIcon, PebbleFlowerLogo } from './Icons';

interface McpConnectModalProps {
  open: boolean;
  onClose: () => void;
}

export const McpConnectModal: React.FC<McpConnectModalProps> = ({ open, onClose }) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  const mcpUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/mcp`;
    }
    return '/mcp';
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

  const copyText = async (text: string, which: 'url' | 'config') => {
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

    if (which === 'url') {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } else {
      setCopiedConfig(true);
      window.setTimeout(() => setCopiedConfig(false), 1800);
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
                Connect an AI client via /mcp
              </h2>
              <p className="mcp-modal__subtitle">
                Live Streamable HTTP endpoint for Scope Cinemas (Sri Lanka)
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

        <p className="mcp-modal__desc">
          Point Claude, ChatGPT, Cursor, or Antigravity at this deployment&apos;s stateless
          Streamable HTTP MCP endpoint to inspect movies, showtimes, LKR pricing, and
          live seat maps in read-only mode.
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
              {copiedUrl ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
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
              {copiedConfig ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copiedConfig ? 'Copied JSON' : 'Copy JSON'}</span>
            </button>
          </div>
          <pre className="mcp-modal__pre">
            <code>{configSnippet}</code>
          </pre>
        </div>

        <div className="mcp-modal__tools">
          <div className="mcp-modal__tools-title">5 Available Read-Only Tools</div>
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
    </div>
  );
};
