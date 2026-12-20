import React, { useMemo } from 'react';
import type { Atmosphere } from '../core/types.ts';

interface Props {
  atmosphere: Atmosphere;
}

/**
 * Lightweight pure-CSS ambient particle overlay matching each atmosphere:
 * - morning: soft golden dust/pollen motes drifting upward
 * - day: subtle diagonal rain streaks
 * - night: warm drifting campfire embers
 *
 * Strictly pointer-events: none and GPU-composited (transform/opacity only).
 */
export const AmbientOverlay: React.FC<Props> = ({ atmosphere }) => {
  const particles = useMemo(() => {
    const count = atmosphere === 'day' ? 28 : 18;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: `${(i * 37 + 11) % 100}%`,
      delay: `${-((i * 0.73) % 8).toFixed(2)}s`,
      duration:
        atmosphere === 'day'
          ? `${(0.95 + (i % 5) * 0.18).toFixed(2)}s`
          : `${(7 + (i % 6) * 1.8).toFixed(2)}s`,
      size: atmosphere === 'day' ? 1 : 2 + (i % 3),
      opacity: atmosphere === 'day' ? 0.18 + (i % 4) * 0.05 : 0.35 + (i % 4) * 0.12,
    }));
  }, [atmosphere]);

  return (
    <div className={`ambient-layer ambient-${atmosphere}`} aria-hidden="true">
      {particles.map(p => (
        <span
          key={p.id}
          className={
            atmosphere === 'day'
              ? 'ambient-raindrop'
              : atmosphere === 'morning'
              ? 'ambient-mote'
              : 'ambient-ember'
          }
          style={{
            left: p.left,
            width: atmosphere === 'day' ? '1px' : `${p.size}px`,
            height: atmosphere === 'day' ? '34px' : `${p.size}px`,
            opacity: p.opacity,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
      <div className={`ambient-vignette vignette-${atmosphere}`} />
    </div>
  );
};
