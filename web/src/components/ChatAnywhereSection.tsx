import React, { useEffect, useRef, useState } from 'react';
import {
  FilePdfIcon,
  IMessageIcon,
  MailIcon,
  SlackIcon,
} from './Icons';

interface ChatAnywhereSectionProps {
  reducedMotion: boolean;
  onOpenMcpModal: () => void;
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
      aria-label="Chat anywhere"
    >
      <div className="chat-sticky">
        <div className="chat-container">
          <div className="chat-copy-col">
            <h3 className="chat-heading">Chat anywhere</h3>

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
              Talk to the same agent on web, Slack, email, or iMessage. One identity,
              one memory, wherever you work.
            </p>

            <button
              type="button"
              className="pebble-btn-dark"
              onClick={onOpenMcpModal}
            >
              <span>LEARN MORE</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="chat-phone-col">
            <div className="iphone-frame" aria-label="Pebble mobile conversation preview">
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
                        Emma, can you take the support queue this week?
                      </div>
                      <div className="imsg-bubble imsg-bubble--emma">
                        On it. I&apos;ll work through everything I can and flag anything
                        sensitive before it goes out.
                      </div>
                      <div className="imsg-bubble imsg-bubble--user">
                        Perfect, thank you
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
                      <span className="slack-channel">#support</span>
                      <span className="slack-meta">· 34 members</span>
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
                            <span className="slack-time">2:14 PM</span>
                          </div>
                          <p className="slack-msg__text">
                            Queue&apos;s clear. 34 tickets resolved today, 2 waiting on your
                            review.
                          </p>
                          <div className="slack-reactions">
                            <span className="slack-reaction">✅ 2</span>
                            <span className="slack-reaction">🎉 3</span>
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
                            <span className="slack-time">2:16 PM</span>
                          </div>
                          <p className="slack-msg__text">amazing work 🙌</p>
                        </div>
                      </div>
                    </div>

                    <div className="slack-composer">
                      <span>Message #support</span>
                    </div>
                  </div>

                  {/* Screen 3: Email */}
                  <div
                    className={`phone-app-screen ${activeIndex === 2 ? 'phone-app-screen--active' : ''}`}
                    aria-hidden={activeIndex !== 2}
                  >
                    <div className="email-header">
                      <span className="email-back">‹ Inbox</span>
                      <span className="email-time">10:42 AM</span>
                    </div>

                    <div className="email-card">
                      <div className="email-sender">
                        <img
                          src="/avatars/agent-05.png"
                          alt="Emma"
                          className="email-avatar"
                        />
                        <div className="email-sender__meta">
                          <span className="email-sender__name">Emma</span>
                          <span className="email-sender__addr">emma@pebble.ai · To: You</span>
                        </div>
                      </div>

                      <h4 className="email-subject">
                        Weekly support recap, ready for review
                      </h4>

                      <p className="email-body">
                        Morning — I wrapped up the week&apos;s queue across web and Slack.
                        186 conversations resolved with a 42s median first response, and 2
                        account escalations are drafted for your approval.
                      </p>

                      <div className="email-attachment">
                        <span className="email-attachment__icon">
                          <FilePdfIcon size={15} />
                        </span>
                        <span className="email-attachment__name">support-recap-w30.pdf</span>
                        <span className="email-attachment__size">2.4 MB</span>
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
