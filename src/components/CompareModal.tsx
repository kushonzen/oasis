import React, { useEffect } from 'react';
import type { RecommendationResult } from '../core/types.ts';
import { getEmotionalTraitLabel } from '../core/emotionalProfile.ts';
import { translateGenre, type AppLocale } from '../utils/i18n.ts';
import { X } from 'lucide-react';

interface Props {
  items: RecommendationResult[];
  locale?: AppLocale;
  onClose: () => void;
}

const COMPARE_TRAITS = [
  'relaxing',
  'dynamism',
  'tension',
  'coziness',
  'atmospheric',
  'immersion',
  'intellectualLoad',
  'senseOfAdventure',
  'socialEngagement',
  'frustration',
];

export const CompareModal: React.FC<Props> = ({ items, locale = 'uk', onClose }) => {
  const isEn = locale === 'en';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (items.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1080,
        background: 'rgba(2,6,23,0.86)',
        backdropFilter: 'blur(6px)',
        overflowY: 'auto',
        padding: '24px 12px',
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel" style={{ maxWidth: '1040px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0, color: 'var(--color-amber)' }}>
            {isEn ? 'Compare recommended games' : 'Порівняння рекомендованих ігор'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="icon-badge-btn"
            aria-label={isEn ? 'Close comparison' : 'Закрити порівняння'}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                <th style={{ textAlign: 'left', padding: '10px', color: '#94a3b8' }}>
                  {isEn ? 'Feature' : 'Характеристика'}
                </th>
                {items.map(item => (
                  <th key={item.game.id} style={{ textAlign: 'left', padding: '10px', color: '#fff', minWidth: '180px' }}>
                    {item.game.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '9px 10px', color: '#94a3b8' }}>
                  {isEn ? 'Overall match' : 'Загальна відповідність'}
                </td>
                {items.map(item => (
                  <td key={item.game.id} style={{ padding: '9px 10px', color: 'var(--color-amber)', fontWeight: 700, fontSize: '1.05rem' }}>
                    {Math.round(item.matchScore)} / 100
                  </td>
                ))}
              </tr>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '9px 10px', color: '#94a3b8' }}>
                  {isEn ? 'Emotional match' : 'Емоційна відповідність'}
                </td>
                {items.map(item => (
                  <td key={item.game.id} style={{ padding: '9px 10px', color: '#e2e8f0' }}>
                    {item.groupScores.emotional !== null ? `${Math.round(item.groupScores.emotional)}%` : '—'}
                  </td>
                ))}
              </tr>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '9px 10px', color: '#94a3b8' }}>
                  {isEn ? 'Genres' : 'Жанри'}
                </td>
                {items.map(item => (
                  <td key={item.game.id} style={{ padding: '9px 10px', color: '#cbd5e1' }}>
                    {item.game.genres.map(g => translateGenre(g, locale)).join(', ')}
                  </td>
                ))}
              </tr>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '9px 10px', color: '#94a3b8' }}>
                  {isEn ? 'Pause / Session' : 'Пауза / Сесія'}
                </td>
                {items.map(item => (
                  <td key={item.game.id} style={{ padding: '9px 10px', color: '#cbd5e1' }}>
                    {item.game.metrics.isPausable === true
                      ? isEn ? 'Pausable' : 'Пауза є'
                      : item.game.metrics.isPausable === false
                      ? isEn ? 'No pause' : 'Без паузи'
                      : isEn ? 'Unknown' : 'Невідомо'}
                    {item.game.metrics.sessionLengthMinutes
                      ? ` · ~${item.game.metrics.sessionLengthMinutes} ${isEn ? 'min' : 'хв'}`
                      : ''}
                  </td>
                ))}
              </tr>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '9px 10px', color: '#94a3b8' }}>
                  {isEn ? 'Data completeness' : 'Повнота даних'}
                </td>
                {items.map(item => (
                  <td key={item.game.id} style={{ padding: '9px 10px', color: '#cbd5e1' }}>
                    {Math.round(item.dataCompleteness * 100)}%
                  </td>
                ))}
              </tr>
              {COMPARE_TRAITS.map(key => (
                <tr key={key} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '8px 10px', color: '#94a3b8' }}>{getEmotionalTraitLabel(key, locale)}</td>
                  {items.map(item => {
                    const val = item.game.emotionalProfile.traits[key];
                    const pct = typeof val === 'number' ? Math.round(val * 100) : null;
                    return (
                      <td key={item.game.id} style={{ padding: '8px 10px' }}>
                        {pct === null ? (
                          <span style={{ color: '#64748b' }}>—</span>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: 'var(--color-amber)', borderRadius: '3px' }} />
                            </div>
                            <span style={{ minWidth: '34px', fontSize: '0.78rem', color: '#e2e8f0' }}>{pct}%</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
