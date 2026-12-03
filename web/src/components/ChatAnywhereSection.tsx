import React, { useEffect, useRef, useState } from 'react';
import {
  FilePdfIcon,
  IMessageIcon,
  MailIcon,
  SlackIcon,
  SyncravixWordmark,
} from './Icons';
import type { ModalTab } from './Navbar';

interface ChatAnywhereSectionProps {
  reducedMotion: boolean;
  onOpenMcpModal: (tab?: ModalTab) => void;
}

type ChannelId = 'imessage' | 'slack' | 'email';

const CHANNELS: { id: ChannelId; label: string }[] = [
  { id: 'imessage', label: 'iMessage' },
  { id: 'slack', label: 'Slack' },
  { id: 'email', label: 'Email' },
];

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

export const ChatAnywhereSection: React.FC<ChatAnywhereSectionProps> = ({
  reducedMotion,
  onOpenMcpModal,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const manualOverrideRef = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;

    const updateChannelFromScroll = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;

      // On compact mobile screens (< 960px), chips stay directly interactive without sticky lock
      if (window.innerWidth < 960) return;

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const totalScrollable = Math.max(1, rect.height - vh);
      const progress = clamp(-rect.top / totalScrollable, 0, 1);

      let nextIndex = 0;
      if (progress >= 0.66) {
        nextIndex = 2;
      } else if (progress >= 0.31) {
        nextIndex = 1;
      }

      if (manualOverrideRef.current !== null) {
        if (Math.abs(progress - manualOverrideRef.current) < 0.08) {
          manualOverrideRef.current = null;
        } else {
          return;
        }
      }

      setActiveIndex((prev) => (prev === nextIndex ? prev : nextIndex));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateChannelFromScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const handleSelectChannel = (idx: number) => {
    setActiveIndex(idx);

    const el = sectionRef.current;
    if (!el || reducedMotion || window.innerWidth < 960) return;

    const targetRatio = idx === 0 ? 0.08 : idx === 1 ? 0.48 : 0.88;
    manualOverrideRef.current = targetRatio;
    const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetScrollY = el.offsetTop + totalScrollable * targetRatio;
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });

    window.setTimeout(() => {
      manualOverrideRef.current = null;
    }, 850);
  };

  return (
    <section
      id="chat-anywhere"
      ref={sectionRef}
      className={`chat-section ${reducedMotion ? 'chat-section--reduced' : ''}`}
      aria-label="Ask anywhere"
    >
      <div className="chat-sticky">
        <div className="chat-container">
          <div className="chat-copy-col">
            <h3 className="chat-heading">Ask anywhere</h3>

            <div className="chat-chips" role="tablist" aria-label="Messaging channels">
              {CHANNELS.map((ch, idx) => {
                const isActive = activeIndex === idx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`chat-chip ${isActive ? 'chat-chip--active' : ''}`}
                    onClick={() => handleSelectChannel(idx)}
                  >
                    <span className="chat-chip__icon">
                      {ch.id === 'imessage' && <IMessageIcon size={14} />}
                      {ch.id === 'slack' && <SlackIcon size={14} />}
                      {ch.id === 'email' && <MailIcon size={14} />}
                    </span>
                    <span>{ch.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="chat-body">
              Ask your AI assistant on Claude, ChatGPT, Cursor, Slack, or iMessage which
              Scope Cinemas shows are booked vs open, and get the direct link to pick seats.
            </p>

            <button
              type="button"
              className="pebble-btn-dark"
              onClick={() => onOpenMcpModal('windows')}
            >
              <span>CONNECT &amp; WINDOWS SETUP</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="chat-phone-col">
            <div className="iphone-frame" aria-label="ScopeMCP mobile conversation preview">
              <div className="iphone-screen">
                <div className="iphone-statusbar">
                  <span className="iphone-time">9:41</span>
                  <div className="iphone-dynamic-island" aria-hidden="true" />
                  <div className="iphone-signals" aria-hidden="true">
                    <span className="signal-bars">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="battery-pill">
                      <span className="battery-fill" />
                    </span>
                  </div>
                </div>

                <div className="iphone-screens-viewport">
                  {/* Screen 1: iMessage */}
                  <div
                    className={`phone-app-screen ${activeIndex === 0 ? 'phone-app-screen--active' : ''}`}
                    aria-hidden={activeIndex !== 0}
                  >
                    <div className="imsg-header">
                      <span className="imsg-back" aria-hidden="true">‹</span>
                      <div className="imsg-contact">
                        <img
                          src="/avatars/agent-05.png"
                          alt="Emma"
                          className="imsg-avatar"
                        />
                        <span className="imsg-name">Emma</span>
                      </div>
                      <span className="imsg-spacer" aria-hidden="true" />
                    </div>

                    <div className="imsg-thread">
                      <div className="imsg-bubble imsg-bubble--user">
                        Emma, is IMAX at Havelock sold out for Zootopia tonight?
                      </div>
                      <div className="imsg-bubble imsg-bubble--emma">
                        7:00 PM IMAX is SOLD OUT (0/304 left). 10:15 PM has 42 seats open
                        (LKR 3,800) with 4 together in Row G. Book:
                        scopecinemas.com/movies/zootopia-2/showtimes
                      </div>
                      <div className="imsg-bubble imsg-bubble--user">
                        Clutch, grabbing Row G
                      </div>
                      <div className="imsg-delivered">Delivered</div>
                      <div className="imsg-bubble imsg-bubble--emma imsg-typing" aria-label="Emma is typing">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                      </div>
                    </div>

                    <div className="imsg-composer">
                      <span className="imsg-plus" aria-hidden="true">+</span>
                      <span className="imsg-input">iMessage</span>
                    </div>
                  </div>

                  {/* Screen 2: Slack */}
                  <div
                    className={`phone-app-screen ${activeIndex === 1 ? 'phone-app-screen--active' : ''}`}
                    aria-hidden={activeIndex !== 1}
                  >
                    <div className="slack-header">
                      <span className="slack-channel">#movie-night</span>
                      <span className="slack-meta">· 14 members</span>
                    </div>

                    <div className="slack-feed">
                      <div className="slack-msg">
                        <img
                          src="/avatars/agent-05.png"
                          alt="Emma"
                          className="slack-avatar"
                        />
                        <div className="slack-msg__body">
                          <div className="slack-msg__meta">
                            <span className="slack-author">Emma</span>
                            <span className="slack-app-badge">APP</span>
                            <span className="slack-time">5:18 PM</span>
                          </div>
                          <p className="slack-msg__text">
                            Checked all 4 Scope cinemas for tonight. CCC Dolby Atmos 6:30 PM
                            has 18 seats left (LKR 1,900), Kiribathgoda Balcony has 12 (LKR
                            1,400).
                          </p>
                          <div className="slack-reactions">
                            <span className="slack-reaction">🎬 4</span>
                            <span className="slack-reaction">🍿 3</span>
                          </div>
                        </div>
                      </div>

                      <div className="slack-thread-divider">
                        <span>1 reply</span>
                      </div>

                      <div className="slack-msg">
                        <img
                          src="/avatars/agent-08.png"
                          alt="Zaria"
                          className="slack-avatar"
                        />
                        <div className="slack-msg__body">
                          <div className="slack-msg__meta">
                            <span className="slack-author">Zaria</span>
                            <span className="slack-time">5:19 PM</span>
                          </div>
                          <p className="slack-msg__text">booking CCC right now 🙌</p>
                        </div>
                      </div>
                    </div>

                    <div className="slack-composer">
                      <span>Message #movie-night</span>
                    </div>
                  </div>

                  {/* Screen 3: Email */}
                  <div
                    className={`phone-app-screen ${activeIndex === 2 ? 'phone-app-screen--active' : ''}`}
                    aria-hidden={activeIndex !== 2}
                  >
                    <div className="email-header">
                      <span className="email-back">‹ Inbox</span>
                      <span className="email-time">4:45 PM</span>
                    </div>

                    <div className="email-card">
                      <div className="email-sender">
                        <img
                          src="/avatars/agent-05.png"
                          alt="Emma"
                          className="email-avatar"
                        />
                        <div className="email-sender__meta">
                          <span className="email-sender__name">
                            Emma · ScopeMCP by <SyncravixWordmark />
                          </span>
                          <span className="email-sender__addr">
                            emma@syncravix.com · To: You
                          </span>
                        </div>
                      </div>

                      <h4 className="email-subject">
                        Weekend IMAX &amp; Gold Class availability
                      </h4>

                      <p className="email-body">
                        Sat 7:00 PM Havelock IMAX is SOLD OUT, while 10:15 PM IMAX (42
                        open, LKR 3,800) and CCC Gold Class 8:30 PM (6 open, LKR 4,500)
                        have pairs together. Open the direct scopecinemas.com link to pick
                        your seats.
                      </p>

                      <div className="email-attachment">
                        <span className="email-attachment__icon">
                          <FilePdfIcon size={15} />
                        </span>
                        <span className="email-attachment__name">
                          scope-showtimes-report.json
                        </span>
                        <span className="email-attachment__size">18 KB</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="iphone-homebar" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
