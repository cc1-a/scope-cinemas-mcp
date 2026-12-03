import React, { useEffect, useState } from 'react';
import { AgentOrbitStage } from './components/AgentOrbitStage';
import { ChatAnywhereSection } from './components/ChatAnywhereSection';
import { GitHubIcon, SyncravixWordmark } from './components/Icons';
import { ManifestoSection } from './components/ManifestoSection';
import { McpConnectModal } from './components/McpConnectModal';
import { ModalTab, Navbar } from './components/Navbar';
import { GITHUB_REPO_URL, SYNCRAVIX_URL } from './data/agents';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

interface AppProps {
  initialModalTab?: ModalTab;
}

export const App: React.FC<AppProps> = ({ initialModalTab = 'connect' }) => {
  const reducedMotion = usePrefersReducedMotion();
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>(initialModalTab);

  const openModal = (tab: ModalTab = initialModalTab) => {
    setModalTab(tab);
    setMcpModalOpen(true);
  };

  return (
    <div className="pebble-root">
      <Navbar onOpenMcpModal={openModal} />

      {/* Continuous orbit-to-scatter tile stage across Sections 1 & 2 */}
      {!reducedMotion && <AgentOrbitStage reducedMotion={false} />}

      <main>
        {/* Section 1 — Hero: orbit of agents */}
        <section
          id="hero"
          className="hero-section"
          aria-label="ScopeMCP Scope Cinemas seat-checker"
        >
          {reducedMotion && <AgentOrbitStage reducedMotion={true} />}

          <div className="hero-center">
            <h1 className="hero-title">
              Skip the sold-out
              <br />
              Scope screens
            </h1>

            <button
              type="button"
              className="pebble-btn-light pebble-btn-light--hero"
              onClick={() => openModal('connect')}
            >
              Connect Scope MCP
            </button>

            <div className="hero-meta-row">
              <span className="hero-meta-row__clients">
                Works in Claude · ChatGPT · Cursor
              </span>
              <div className="hero-quick-links" aria-label="Quick setup links">
                <button
                  type="button"
                  className="hero-quick-link"
                  onClick={() => openModal('prompt')}
                >
                  Ready Prompt
                </button>
                <span className="hero-quick-dot" aria-hidden="true">·</span>
                <button
                  type="button"
                  className="hero-quick-link"
                  onClick={() => openModal('windows')}
                >
                  Windows Setup
                </button>
                <span className="hero-quick-dot" aria-hidden="true">·</span>
                <button
                  type="button"
                  className="hero-quick-link"
                  onClick={() => openModal('skill')}
                >
                  SKILL.md
                </button>
                <span className="hero-quick-dot" aria-hidden="true">·</span>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hero-quick-link hero-quick-link--gh"
                >
                  <GitHubIcon size={12} />
                  <span>GitHub ↗</span>
                </a>
              </div>
              <a
                href={SYNCRAVIX_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hero-built-by"
              >
                <span>Built by</span>
                <SyncravixWordmark />
              </a>
            </div>
          </div>

          <div className="hero-works-with">
            <span className="hero-works-with__label">Checks</span>
            <span className="hero-works-with__more">
              IMAX · Atmos · Gold Class · 4 Cinemas
            </span>
          </div>
        </section>

        {/* Section 2 — Manifesto (scroll-scrubbed) */}
        <ManifestoSection reducedMotion={reducedMotion} />

        {/* Section 3 — Ask anywhere (pinned) */}
        <ChatAnywhereSection
          reducedMotion={reducedMotion}
          onOpenMcpModal={openModal}
        />
      </main>

      <McpConnectModal
        open={mcpModalOpen}
        initialTab={modalTab}
        onTabChange={setModalTab}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
};

export default App;
