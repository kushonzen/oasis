import React from 'react';
import type { EmotionalTraitVector, Locale } from '../core/types.ts';
import { getEmotionalTraitDefinitions, getEmotionalTraitLabel } from '../core/emotionalProfile.ts';

interface Props {
  traits: EmotionalTraitVector;
  targetTraits?: EmotionalTraitVector;
  locale?: Locale;
  compact?: boolean;
}

const RADAR_KEYS = [
  'relaxing',
  'dynamism',
  'tension',
  'atmospheric',
  'coziness',
  'immersion',
  'intellectualLoad',
  'senseOfAdventure',
];

export const EmotionalChart: React.FC<Props> = ({
  traits,
  targetTraits,
  locale = 'ru',
  compact = false,
}) => {
  const size = compact ? 210 : 250;
  const center = size / 2;
  const radius = size / 2 - 42;
  const n = RADAR_KEYS.length;

  const getPoint = (index: number, value: number): [number, number] => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    const r = radius * Math.max(0, Math.min(1, value));
    return [center + r * Math.cos(angle), center + r * Math.sin(angle)];
  };

  const toPolygon = (vec: EmotionalTraitVector) =>
    RADAR_KEYS.map((key, i) => {
      const val = typeof vec[key] === 'number' ? vec[key]! : 0;
      const [x, y] = getPoint(i, val);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  const allDefs = getEmotionalTraitDefinitions();

  return (
    <div style={{ display: 'flex', flexDirection: compact ? 'column' : 'row', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-label="Emotional game profile radar chart"
        style={{ flexShrink: 0 }}
      >
        {[0.25, 0.5, 0.75, 1].map(ring => (
          <polygon
            key={ring}
            points={RADAR_KEYS.map((_, i) => {
              const [x, y] = getPoint(i, ring);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            }).join(' ')}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
        ))}
        {RADAR_KEYS.map((_, i) => {
          const [x, y] = getPoint(i, 1);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={x}
              y2={y}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          );
        })}

        {targetTraits && (
          <polygon
            points={toPolygon(targetTraits)}
            fill="rgba(56, 189, 248, 0.16)"
            stroke="#38bdf8"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )}

        <polygon
          points={toPolygon(traits)}
          fill="rgba(245, 158, 11, 0.28)"
          stroke="#f59e0b"
          strokeWidth="2"
        />

        {RADAR_KEYS.map((key, i) => {
          const [x, y] = getPoint(i, 1.22);
          const shortLabel = getEmotionalTraitLabel(key, locale).split(' ')[0];
          return (
            <text
              key={key}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#cbd5e1"
              fontSize="10"
            >
              {shortLabel}
            </text>
          );
        })}
      </svg>

      {!compact && (
        <div style={{ flex: 1, minWidth: '240px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px' }}>
          {allDefs.map(def => {
            const val = traits[def.key];
            if (typeof val !== 'number') return null;
            const targetVal = targetTraits?.[def.key];
            return (
              <div key={def.key} style={{ fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px', color: '#cbd5e1' }}>
                  <span>{def.label[locale]}</span>
                  <span style={{ color: '#f59e0b' }}>{Math.round(val * 100)}%</span>
                </div>
                <div style={{ position: 'relative', height: '5px', borderRadius: '4px', background: 'rgba(255,255,255,0.1)' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.round(val * 100)}%`,
                      borderRadius: '4px',
                      background: 'linear-gradient(90deg, #d97706, #fbbf24)',
                    }}
                  />
                  {typeof targetVal === 'number' && (
                    <div
                      title={`Цель: ${Math.round(targetVal * 100)}%`}
                      style={{
                        position: 'absolute',
                        top: '-2px',
                        bottom: '-2px',
                        left: `${Math.round(targetVal * 100)}%`,
                        width: '2px',
                        background: '#38bdf8',
                      }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
