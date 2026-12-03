import React, { useEffect, useState } from 'react';
import { GITHUB_REPO_URL, SYNCRAVIX_URL } from '../data/agents';
import { CloseIcon, MenuIcon, PebbleFlowerLogo, SyncravixWordmark } from './Icons';

export type ModalTab = 'connect' | 'prompt' | 'windows' | 'skill';

interface NavbarProps {
  onOpenMcpModal: (tab?: ModalTab) => void;
}

type NavItem =
  | { label: string; kind: 'scroll'; targetId: string }
  | { label: string; kind: 'modal'; tab: ModalTab }
  | { label: string; kind: 'external'; href: string };

const NAV_LINKS: NavItem[] = [
  { label: 'Overview', kind: 'scroll', targetId: 'hero' },
  { label: 'Manifesto', kind: 'scroll', targetId: 'manifesto' },
  { label: 'Demo', kind: 'scroll', targetId: 'chat-anywhere' },
  { label: 'Windows Setup', kind: 'modal', tab: 'windows' },
  { label: 'GitHub', kind: 'external', href: GITHUB_REPO_URL },
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenMcpModal }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleLinkClick = (item: NavItem) => {
    setMobileOpen(false);
    if (item.kind === 'modal') {
      onOpenMcpModal(item.tab);
      return;
    }
    if (item.kind === 'scroll') {
      const el = document.getElementById(item.targetId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className={`pebble-nav ${scrolled ? 'pebble-nav--scrolled' : ''}`}>
      <div className="pebble-nav__inner">
        <div className="pebble-brand-group">
          <a
            href="#hero"
            className="pebble-brand"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
              setMobileOpen(false);
            }}
          >
            <PebbleFlowerLogo size={22} />
            <span className="pebble-brand__name">ScopeMCP</span>
          </a>
          <a
            href={SYNCRAVIX_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="pebble-brand__by"
            aria-label="ScopeMCP by Syncravix"
          >
            <span className="pebble-brand__by-label">by</span>
            <SyncravixWordmark />
          </a>
        </div>

        <nav className="pebble-nav__pill" aria-label="Primary">
          {NAV_LINKS.map((item) =>
            item.kind === 'external' ? (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="pebble-nav__link"
              >
                {item.label}
              </a>
            ) : (
              <button
                key={item.label}
                type="button"
                className="pebble-nav__link"
                onClick={() => handleLinkClick(item)}
              >
                {item.label}
              </button>
            ),
          )}
        </nav>

        <div className="pebble-nav__actions">
          <button
            type="button"
            className="pebble-nav__login"
            onClick={() => onOpenMcpModal('skill')}
          >
            SKILL.md
          </button>
          <button
            type="button"
            className="pebble-btn-light pebble-btn-light--nav"
            onClick={() => onOpenMcpModal('connect')}
          >
            Connect MCP
          </button>
          <button
            type="button"
            className="pebble-nav__hamburger"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="pebble-mobile-menu" role="dialog" aria-label="Mobile Navigation">
          <div className="pebble-mobile-menu__links">
            {NAV_LINKS.map((item) =>
              item.kind === 'external' ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pebble-mobile-menu__link"
                  onClick={() => setMobileOpen(false)}
                >
                  {item.label} ↗
                </a>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  className="pebble-mobile-menu__link"
                  onClick={() => handleLinkClick(item)}
                >
                  {item.label}
                </button>
              ),
            )}
          </div>
          <div className="pebble-mobile-menu__footer">
            <button
              type="button"
              className="pebble-mobile-menu__login"
              onClick={() => {
                setMobileOpen(false);
                onOpenMcpModal('skill');
              }}
            >
              SKILL.md
            </button>
            <button
              type="button"
              className="pebble-btn-light pebble-btn-light--full"
              onClick={() => {
                setMobileOpen(false);
                onOpenMcpModal('connect');
              }}
            >
              Connect MCP
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
