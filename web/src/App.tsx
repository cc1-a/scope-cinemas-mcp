import React, { useEffect, useState } from 'react';
import { AgentOrbitStage } from './components/AgentOrbitStage';
import { ChatAnywhereSection } from './components/ChatAnywhereSection';
import {
  GitHubIcon,
  GoogleCalendarIcon,
  IMessageIcon,
  LinearIcon,
  MailIcon,
  NotionIcon,
  SlackIcon,
  StripeIcon,
} from './components/Icons';
import { ManifestoSection } from './components/ManifestoSection';
import { McpConnectModal } from './components/McpConnectModal';
import { Navbar } from './components/Navbar';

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

export const App: React.FC = () => {
  const reducedMotion = usePrefersReducedMotion();
  const [mcpModalOpen, setMcpModalOpen] = useState(false);

  return (
    <div className="pebble-root">
      <Navbar onOpenMcpModal={() => setMcpModalOpen(true)} />

      {/* Continuous orbit-to-scatter tile stage across Sections 1 & 2 */}
      {!reducedMotion && <AgentOrbitStage reducedMotion={false} />}

      <main>
        {/* Section 1 — Hero: orbit of agents */}
        <section id="hero" className="hero-section" aria-label="Pebble cloud AI agents">
          {reducedMotion && <AgentOrbitStage reducedMotion={true} />}

          <div className="hero-center">
            <h1 className="hero-title">
              Agents that live
              <br />
              in the cloud
            </h1>

            <button
              type="button"
              className="pebble-btn-light pebble-btn-light--hero"
              onClick={() => setMcpModalOpen(true)}
            >
              Make your first agent
            </button>

            <div className="hero-chat-on">
              <span className="hero-chat-on__label">Chat on</span>
              <div className="hero-chat-on__icons" aria-label="Slack, Mail, iMessage">
                <span className="hero-chat-on__badge" title="Slack">
                  <SlackIcon size={13} />
                </span>
                <span className="hero-chat-on__badge" title="Mail">
                  <MailIcon size={13} />
                </span>
                <span className="hero-chat-on__badge" title="iMessage">
                  <IMessageIcon size={13} />
                </span>
              </div>
            </div>
          </div>

          <div className="hero-works-with">
            <span className="hero-works-with__label">Works with</span>
            <div
              className="hero-works-with__icons"
              aria-label="Notion, Linear, Google Calendar, GitHub, Stripe"
            >
              <span title="Notion">
                <NotionIcon size={16} />
              </span>
              <span title="Linear">
                <LinearIcon size={16} />
              </span>
              <span title="Google Calendar">
                <GoogleCalendarIcon size={16} />
              </span>
              <span title="GitHub">
                <GitHubIcon size={16} />
              </span>
              <span title="Stripe">
                <StripeIcon size={16} />
              </span>
            </div>
            <span className="hero-works-with__more">+100 more</span>
          </div>
        </section>

        {/* Section 2 — Manifesto (scroll-scrubbed) */}
        <ManifestoSection reducedMotion={reducedMotion} />

        {/* Section 3 — Chat anywhere (pinned) */}
        <ChatAnywhereSection
          reducedMotion={reducedMotion}
          onOpenMcpModal={() => setMcpModalOpen(true)}
        />
      </main>

      <McpConnectModal
        open={mcpModalOpen}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
};

export default App;
