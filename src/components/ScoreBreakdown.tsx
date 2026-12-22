import React from 'react';
import type { RecommendationResult } from '../core/types.ts';
import type { AppLocale } from '../utils/i18n.ts';

interface Props {
  result: RecommendationResult;
  locale?: AppLocale;
}

const GROUP_LABELS: Record<AppLocale, Record<string, string>> = {
  uk: {
    emotional: 'Емоції',
    gameplayPreferences: 'Вподобання',
    sessionContext: 'Контекст сесії',
    technical: 'Техніка',
    commercial: 'Бюджет',
    social: 'Соціальний режим',
  },
  en: {
    emotional: 'Emotions',
    gameplayPreferences: 'Preferences',
    sessionContext: 'Session context',
    technical: 'Technical',
    commercial: 'Budget',
    social: 'Social mode',
  },
};

const STATUS_COLORS: Record<string, string> = {
  matched: '#34d399',
  partial: '#fbbf24',
  mismatched: '#f87171',
  unknown: '#94a3b8',
  excluded: '#64748b',
};

export const ScoreBreakdown: React.FC<Props> = ({ result, locale = 'uk' }) => {
  const isEn = locale === 'en';
  const groupLabels = GROUP_LABELS[locale];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
        {Object.entries(result.groupScores).map(([key, score]) => (
          <div
            key={key}
            style={{
              padding: '10px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{groupLabels[key] ?? key}</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: score === null ? '#64748b' : '#f8fafc', marginTop: '2px' }}>
              {score === null ? '—' : `${Math.round(score)}%`}
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
        <span>{isEn ? 'Mismatch' : 'Розбіжність'}: <strong style={{ color: '#e2e8f0' }}>{result.rawDistance.toFixed(3)}</strong></span>
        <span>{isEn ? 'Missing data' : 'Брак даних'}: <strong style={{ color: '#fbbf24' }}>+{result.uncertaintyPenalty.toFixed(3)}</strong></span>
        <span>{isEn ? 'Atmosphere boost' : 'Бонус атмосфери'}: <strong style={{ color: '#34d399' }}>−{result.contextAdjustment.toFixed(3)}</strong></span>
        <span>{isEn ? 'Data completeness' : 'Повнота даних'}: <strong style={{ color: '#e2e8f0' }}>{Math.round(result.dataCompleteness * 100)}%</strong></span>
        <span>{isEn ? 'Confidence' : 'Достовірність'}: <strong style={{ color: '#e2e8f0' }}>{Math.round(result.dataConfidence * 100)}%</strong></span>
      </div>

      <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', textAlign: 'left', color: '#94a3b8' }}>
              <th style={{ padding: '8px 10px' }}>{isEn ? 'Criterion' : 'Критерій'}</th>
              <th style={{ padding: '8px 10px' }}>{isEn ? 'Group' : 'Група'}</th>
              <th style={{ padding: '8px 10px' }}>{isEn ? 'Weight' : 'Важливість'}</th>
              <th style={{ padding: '8px 10px' }}>{isEn ? 'Gap' : 'Різниця'}</th>
              <th style={{ padding: '8px 10px' }}>{isEn ? 'Impact' : 'Вплив'}</th>
            </tr>
          </thead>
          <tbody>
            {result.contributions.map(c => (
              <tr key={c.key} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: '7px 10px', color: '#f1f5f9' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: STATUS_COLORS[c.status] ?? '#94a3b8',
                      marginRight: '8px',
                    }}
                  />
                  {c.label}
                </td>
                <td style={{ padding: '7px 10px', color: '#94a3b8' }}>{groupLabels[c.group] ?? c.group}</td>
                <td style={{ padding: '7px 10px', color: '#cbd5e1' }}>{c.effectiveWeight.toFixed(2)}</td>
                <td style={{ padding: '7px 10px', color: c.mismatch === null ? '#64748b' : '#cbd5e1' }}>
                  {c.mismatch === null ? (isEn ? 'unknown' : 'невідомо') : c.mismatch.toFixed(2)}
                </td>
                <td style={{ padding: '7px 10px', color: '#cbd5e1' }}>
                  {c.status === 'excluded'
                    ? isEn ? 'excluded' : 'виключено'
                    : c.status === 'unknown'
                    ? isEn ? 'no data' : 'немає даних'
                    : c.weightedMismatch.toFixed(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
