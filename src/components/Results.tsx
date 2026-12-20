import React, { useState } from 'react';
import type { EnrichedGame, RecommendationResult, UserFeedbackType } from '../core/types.ts';
import type { ApiRecommendationResponse } from '../utils/api.ts';
import { GameCard } from './GameCard.tsx';
import { CompareModal } from './CompareModal.tsx';
import { getTranslations, type AppLocale } from '../utils/i18n.ts';
import { Scale, RotateCcw, Database } from 'lucide-react';

interface Props {
  response: ApiRecommendationResponse;
  locale: AppLocale;
  favorites: number[];
  feedbackMap: Record<number, UserFeedbackType>;
  onReset: () => void;
  onOpenDetails: (game: EnrichedGame, rec?: RecommendationResult) => void;
  onWatchTrailer: (clipUrl: string | null, fallbackUrl: string | null, title: string) => void;
  onToggleFavorite: (gameId: number) => void;
  onFeedback: (gameId: number, type: UserFeedbackType) => void;
}

export const Results: React.FC<Props> = ({
  response,
  locale,
  favorites,
  feedbackMap,
  onReset,
  onOpenDetails,
  onWatchTrailer,
  onToggleFavorite,
  onFeedback,
}) => {
  const t = getTranslations(locale);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  const toggleCompare = (gameId: number) => {
    setCompareIds(prev => {
      if (prev.includes(gameId)) return prev.filter(id => id !== gameId);
      if (prev.length >= 3) return [...prev.slice(1), gameId];
      return [...prev, gameId];
    });
  };

  const compareItems = response.results.filter(r => compareIds.includes(r.game.id));

  return (
    <div style={{ width: '100%', maxWidth: '1180px', margin: '0 auto' }}>
      <div className="glass-panel mb-6" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 className="text-amber" style={{ margin: 0, fontSize: '1.5rem' }}>
            {response.results.length > 0 ? t.resultsFound : t.resultsEmpty}
          </h2>
          <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <span>{t.analyzed}: {response.totalCandidates}</span>
            <span>{t.excluded}: {response.excludedCount}</span>
            <span>{t.belowThreshold}: {response.belowThresholdCount}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Database size={12} /> {response.mode === 'backend_sqlite' ? 'SQLite API' : 'Local cache'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {compareIds.length >= 2 && (
            <button type="button" className="glass-button active" onClick={() => setShowCompare(true)}>
              <Scale size={15} /> {t.compare} ({compareIds.length})
            </button>
          )}
          <button type="button" className="glass-button" onClick={onReset}>
            <RotateCcw size={15} /> {t.editRequest}
          </button>
        </div>
      </div>

      {response.message && (
        <div className="glass-panel mb-6" style={{ textAlign: 'center', color: '#e2e8f0', padding: '28px' }}>
          <p style={{ margin: 0, fontSize: '1rem' }}>{response.message}</p>
          {Object.keys(response.exclusionReasonsSummary).length > 0 && (
            <div style={{ marginTop: '12px', fontSize: '0.82rem', color: '#94a3b8' }}>
              Причины отсева:{' '}
              {Object.entries(response.exclusionReasonsSummary)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {response.results.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '24px', marginBottom: '36px' }}>
          {response.results.map(rec => (
            <GameCard
              key={rec.game.id}
              game={rec.game}
              locale={locale}
              recommendation={rec}
              isFavorite={favorites.includes(rec.game.id)}
              selectedForCompare={compareIds.includes(rec.game.id)}
              feedback={feedbackMap[rec.game.id]}
              onOpenDetails={onOpenDetails}
              onWatchTrailer={onWatchTrailer}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={toggleCompare}
              onFeedback={onFeedback}
            />
          ))}
        </div>
      )}

      {showCompare && <CompareModal items={compareItems} locale={locale} onClose={() => setShowCompare(false)} />}
    </div>
  );
};
