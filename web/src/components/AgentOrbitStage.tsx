import React, { useEffect, useRef, useState } from 'react';
import { AGENTS, AgentCharacter } from '../data/agents';

interface AgentOrbitStageProps {
  reducedMotion: boolean;
}

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const AgentTile: React.FC<{
  agent: AgentCharacter;
  isHovered: boolean;
  tooltipBelow?: boolean;
  onEnter?: () => void;
  onLeave?: () => void;
  style?: React.CSSProperties;
  className?: string;
}> = ({ agent, isHovered, tooltipBelow = false, onEnter, onLeave, style, className = '' }) => {
  return (
    <div
      className={`agent-tile ${isHovered ? 'agent-tile--hovered' : ''} ${className}`}
      style={style}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      onBlur={onLeave}
      tabIndex={0}
      aria-label={`${agent.name}, ${agent.role}`}
    >
      <div className="agent-tile__frame">
        <img
          src={agent.avatar}
          alt={`${agent.name} — ${agent.role}`}
          className="agent-tile__img"
          loading="eager"
          decoding="async"
          draggable={false}
        />
      </div>
      <div
        className={`agent-tooltip ${tooltipBelow ? 'agent-tooltip--below' : ''}`}
        role="tooltip"
        aria-hidden={!isHovered}
      >
        <span className="agent-tooltip__name">{agent.name}</span>
        <span className="agent-tooltip__role">{agent.role}</span>
      </div>
    </div>
  );
};

export const AgentOrbitStage: React.FC<AgentOrbitStageProps> = ({ reducedMotion }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [tooltipBelowMap, setTooltipBelowMap] = useState<Record<number, boolean>>({});
  const hoveredIndexRef = useRef<number | null>(null);
  hoveredIndexRef.current = hoveredIndex;

  useEffect(() => {
    if (reducedMotion) return;

    let rafId = 0;
    const startTime = performance.now();
    // ~60 seconds per revolution
    const angularVelocity = (Math.PI * 2) / 60000;

    const update = (now: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scrollY = window.scrollY;

      // Ellipse radii sized so center Hero copy & CTA remain unobstructed from 390px to 1440px+
      const isCompact = vw <= 640;
      const isTablet = vw > 640 && vw < 1024;
      const rx = isCompact
        ? Math.max(vw * 0.445, 168)
        : isTablet
          ? Math.min(vw * 0.41, 410)
          : Math.min(vw * 0.4, 560);
      const ry = isCompact
        ? clamp(vh * 0.34, 248, 295)
        : isTablet
          ? clamp(vh * 0.34, 240, 295)
          : clamp(vh * 0.36, 255, 325);
      const baseTileScale = isCompact ? 0.68 : isTablet ? 0.88 : 1;

      // Scatter transition between Hero (0.12*vh) and Manifesto (0.92*vh)
      const scatterStart = vh * 0.1;
      const scatterEnd = vh * 0.92;
      const rawScatter = clamp((scrollY - scatterStart) / Math.max(1, scatterEnd - scatterStart), 0, 1);
      const scatter = easeInOutCubic(rawScatter);

      // Fade stage out cleanly as Section 3 ("Chat anywhere") scrolls up into view
      const chatEl = document.getElementById('chat-anywhere');
      const chatTop = chatEl ? chatEl.offsetTop : vh * 3;
      const fadeStart = chatTop - vh * 0.72;
      const fadeEnd = chatTop - vh * 0.16;
      const exitFade = clamp((scrollY - fadeStart) / Math.max(1, fadeEnd - fadeStart), 0, 1);
      const stageOpacity = 1 - exitFade;

      if (stageRef.current) {
        stageRef.current.style.opacity = stageOpacity.toFixed(3);
        stageRef.current.style.visibility = stageOpacity <= 0.01 ? 'hidden' : 'visible';
      }

      const elapsed = now - startTime;
      const baseAngle = elapsed * angularVelocity;
      const nextTooltipBelow: Record<number, boolean> = {};

      for (let i = 0; i < AGENTS.length; i++) {
        const el = tileRefs.current[i];
        if (!el) continue;

        const agent = AGENTS[i];
        const angle = baseAngle + (i / AGENTS.length) * Math.PI * 2 - Math.PI / 2;

        // Orbit coordinates relative to viewport center
        const orbitX = Math.cos(angle) * rx;
        const orbitY = Math.sin(angle) * ry;

        // Scattered coordinates relative to viewport center; on mobile keep tiles outside the center text band
        const scatterSpreadX = isCompact ? 0.92 : 1;
        const rawScatterY = isCompact
          ? agent.scatterY >= 0
            ? 28 + (Math.abs(agent.scatterY) / 42) * 14
            : -(28 + (Math.abs(agent.scatterY) / 42) * 14)
          : agent.scatterY;
        const scatterX = (agent.scatterX / 100) * vw * scatterSpreadX;
        const scatterY = (rawScatterY / 100) * vh;

        const x = orbitX + (scatterX - orbitX) * scatter;
        const y = orbitY + (scatterY - orbitY) * scatter;

        const isHovered = hoveredIndexRef.current === i;
        const endScale = (isCompact ? Math.min(agent.scatterScale, 0.86) : agent.scatterScale) * baseTileScale;
        const targetScale =
          (baseTileScale + (endScale - baseTileScale) * scatter) *
          (isHovered ? 1.18 : 1);
        const hoverLift = isHovered ? -6 : 0;

        // In Hero (scatter ~ 0) all tiles are opaque; in Manifesto (scatter -> 1) dim far/mobile tiles
        const endOpacity = isCompact ? Math.min(agent.scatterOpacity, 0.36) : agent.scatterOpacity;
        const depthOpacity = 1 + (endOpacity - 1) * scatter;
        const finalOpacity = isHovered ? 1 : depthOpacity;

        // Above text in Hero only slightly, strictly behind Manifesto text (z=10) when scattered
        const zIdx = isHovered ? 50 : scatter > 0.25 ? agent.scatterZ : 4;

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + hoverLift).toFixed(2)}px, 0) scale(${targetScale.toFixed(3)})`;
        el.style.opacity = finalOpacity.toFixed(3);
        el.style.zIndex = String(zIdx);

        if (isHovered) {
          nextTooltipBelow[i] = y < -vh * 0.27;
        }
      }

      if (hoveredIndexRef.current !== null) {
        const idx = hoveredIndexRef.current;
        setTooltipBelowMap((prev) =>
          prev[idx] === nextTooltipBelow[idx] ? prev : { ...prev, [idx]: nextTooltipBelow[idx] },
        );
      }

      rafId = requestAnimationFrame(update);
    };

    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  if (reducedMotion) {
    // Static Hero ellipse ring when prefers-reduced-motion: reduce is active
    return (
      <div className="agent-orbit-static" aria-label="Pebble AI agent roster">
        {AGENTS.map((agent, i) => {
          const angle = (i / AGENTS.length) * Math.PI * 2 - Math.PI / 2;
          const xPct = Math.cos(angle) * 39;
          const yPct = Math.sin(angle) * 35;
          const isHovered = hoveredIndex === i;
          return (
            <AgentTile
              key={agent.id}
              agent={agent}
              isHovered={isHovered}
              tooltipBelow={yPct < -24}
              onEnter={() => setHoveredIndex(i)}
              onLeave={() => setHoveredIndex((cur) => (cur === i ? null : cur))}
              style={{
                left: `calc(50% + ${xPct.toFixed(2)}vw)`,
                top: `calc(50% + ${yPct.toFixed(2)}vh)`,
                transform: `translate3d(-50%, -50%, 0) scale(${isHovered ? 1.14 : 1})`,
                zIndex: isHovered ? 50 : 4,
              }}
            />
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className="agent-orbit-stage"
      aria-label="Pebble AI agent roster"
    >
      <div className="agent-orbit-stage__center">
        {AGENTS.map((agent, i) => {
          const isHovered = hoveredIndex === i;
          return (
            <div
              key={agent.id}
              ref={(el) => {
                tileRefs.current[i] = el;
              }}
              className="agent-orbit-slot"
            >
              <AgentTile
                agent={agent}
                isHovered={isHovered}
                tooltipBelow={Boolean(tooltipBelowMap[i])}
                onEnter={() => setHoveredIndex(i)}
                onLeave={() => setHoveredIndex((cur) => (cur === i ? null : cur))}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
