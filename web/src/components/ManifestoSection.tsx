import React, { useEffect, useRef, useState } from 'react';
import { AGENTS } from '../data/agents';
import { AgentTile } from './AgentOrbitStage';

interface ManifestoSectionProps {
  reducedMotion: boolean;
}

const STATEMENT =
  "Customers shouldn't tap through eight dates and four cinemas just to find every row booked red. ScopeMCP checks live Scope Cinemas seat maps, finds adjacent seats and LKR prices, and returns the exact link to go book.";

const WORDS = STATEMENT.split(' ');

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

export const ManifestoSection: React.FC<ManifestoSectionProps> = ({ reducedMotion }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(reducedMotion ? 1 : 0);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setProgress(1);
      return;
    }

    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // Start lighting words shortly after Section 2 enters, finish before sticky unpins
      const scrollable = Math.max(1, rect.height - vh);
      const raw = (-rect.top + vh * 0.15) / (scrollable * 0.85);
      setProgress(clamp(raw, 0, 1));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const litCount = reducedMotion
    ? WORDS.length
    : Math.round(progress * WORDS.length);

  return (
    <section
      id="manifesto"
      ref={sectionRef}
      className={`manifesto-section ${reducedMotion ? 'manifesto-section--reduced' : ''}`}
      aria-label="Agent manifesto"
    >
      <div className="manifesto-sticky">
        {reducedMotion && (
          <div className="manifesto-static-scatter" aria-hidden="true">
            {AGENTS.map((agent) => (
              <AgentTile
                key={agent.id}
                agent={agent}
                isHovered={hoveredId === agent.id}
                onEnter={() => setHoveredId(agent.id)}
                onLeave={() => setHoveredId((cur) => (cur === agent.id ? null : cur))}
                style={{
                  left: `calc(50% + ${agent.scatterX}vw)`,
                  top: `calc(50% + ${agent.scatterY}vh)`,
                  transform: `translate3d(-50%, -50%, 0) scale(${agent.scatterScale})`,
                  opacity: agent.scatterOpacity,
                  zIndex: hoveredId === agent.id ? 50 : agent.scatterZ,
                }}
              />
            ))}
          </div>
        )}

        <div className="manifesto-content">
          <p className="manifesto-statement">
            {WORDS.map((word, index) => {
              const isLit = index < litCount;
              return (
                <React.Fragment key={index}>
                  <span
                    className={`manifesto-word ${isLit ? 'manifesto-word--lit' : ''}`}
                  >
                    {word}
                  </span>
                  {index < WORDS.length - 1 ? ' ' : ''}
                </React.Fragment>
              );
            })}
          </p>
        </div>
      </div>
    </section>
  );
};
