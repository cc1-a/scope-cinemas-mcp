import React, { useEffect, useState } from 'react';
import { CloseIcon, MenuIcon, PebbleFlowerLogo } from './Icons';

interface NavbarProps {
  onOpenMcpModal: () => void;
}

const NAV_LINKS = [
  { label: 'Product', targetId: 'hero' },
  { label: 'Solutions', targetId: 'manifesto' },
  { label: 'Enterprise', targetId: 'chat-anywhere' },
  { label: 'Pricing', action: 'modal' as const },
  { label: 'Blog', targetId: 'manifesto' },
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

  const handleLinkClick = (item: (typeof NAV_LINKS)[number]) => {
    setMobileOpen(false);
    if (item.action === 'modal') {
      onOpenMcpModal();
      return;
    }
    if (item.targetId) {
      const el = document.getElementById(item.targetId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className={`pebble-nav ${scrolled ? 'pebble-nav--scrolled' : ''}`}>
      <div className="pebble-nav__inner">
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
          <span className="pebble-brand__name">Pebble</span>
        </a>

        <nav className="pebble-nav__pill" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="pebble-nav__link"
              onClick={() => handleLinkClick(item)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="pebble-nav__actions">
          <button
            type="button"
            className="pebble-nav__login"
            onClick={onOpenMcpModal}
          >
            Log in
          </button>
          <button
            type="button"
            className="pebble-btn-light pebble-btn-light--nav"
            onClick={onOpenMcpModal}
          >
            Make your first agent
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
            {NAV_LINKS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="pebble-mobile-menu__link"
                onClick={() => handleLinkClick(item)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="pebble-mobile-menu__footer">
            <button
              type="button"
              className="pebble-mobile-menu__login"
              onClick={() => {
                setMobileOpen(false);
                onOpenMcpModal();
              }}
            >
              Log in
            </button>
            <button
              type="button"
              className="pebble-btn-light pebble-btn-light--full"
              onClick={() => {
                setMobileOpen(false);
                onOpenMcpModal();
              }}
            >
              Make your first agent
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
