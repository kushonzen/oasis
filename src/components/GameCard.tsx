import React from 'react';
import type { EnrichedGame, RecommendationResult, UserFeedbackType } from '../core/types.ts';
import { Play, Heart, Scale, PauseCircle } from 'lucide-react';
import { getExternalTrailerLink, getPlayableTrailerUrl } from '../core/mediaManager.ts';
import { getTranslations, translateGenre, type AppLocale } from '../utils/i18n.ts';

interface Props {
  game: EnrichedGame;
  locale?: AppLocale;
  recommendation?: RecommendationResult;
  isFavorite?: boolean;
  selectedForCompare?: boolean;
  feedback?: UserFeedbackType;
  onOpenDetails: (game: EnrichedGame, rec?: RecommendationResult) => void;
  onWatchTrailer: (clipUrl: string | null, fallbackUrl: string | null, title: string) => void;
  onToggleFavorite?: (gameId: number) => void;
  onToggleCompare?: (gameId: number) => void;
  onFeedback?: (gameId: number, type: UserFeedbackType) => void;
}

export const GameCard: React.FC<Props> = ({
  game,
  locale = 'uk',
  recommendation,
  isFavorite = false,
  selectedForCompare = false,
  onOpenDetails,
  onWatchTrailer,
  onToggleFavorite,
  onToggleCompare,
}) => {
  const t = getTranslations(locale);
  const playableClip = getPlayableTrailerUrl(game);
  const trailerSearchUrl = getExternalTrailerLink(game);
  const matchScore = recommendation ? Math.round(recommendation.matchScore) : null;
  const topReason = recommendation?.explanation.reasons[0] ?? null;

  return (
    <div
      className="glass-panel animate-fade-in"
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, height: '100%' }}
    >
      <div style={{ position: 'relative', height: '185px', cursor: 'pointer' }} onClick={() => onOpenDetails(game, recommendation)}>
        {game.background_image ? (
          <img
            src={game.background_image}
            alt={game.name}
            loading="lazy"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #1e293b, #0f172a)' }} />
        )}

        {matchScore !== null && (
          <div
            title="Степень соответствия запросу (0–100)"
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              padding: '5px 11px',
              borderRadius: '999px',
              background: 'rgba(10, 14, 23, 0.84)',
              border: '1px solid rgba(245, 158, 11, 0.7)',
              color: '#fbbf24',
              fontWeight: 600,
              fontSize: '0.86rem',
              backdropFilter: 'blur(8px)',
            }}
          >
            {matchScore} / 100
          </div>
        )}

        <div
          style={{ position: 'absolute', top: '12px', left: '12px', display: 'flex', gap: '6px' }}
          onClick={e => e.stopPropagation()}
        >
          {onToggleFavorite && (
            <button
              type="button"
              className="icon-badge-btn"
              onClick={() => onToggleFavorite(game.id)}
              aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
              style={{ color: isFavorite ? '#f43f5e' : '#e2e8f0' }}
            >
              <Heart size={15} fill={isFavorite ? '#f43f5e' : 'none'} />
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              className="icon-badge-btn"
              onClick={() => onToggleCompare(game.id)}
              aria-label="Сравнить игру"
              style={{
                color: selectedForCompare ? '#38bdf8' : '#e2e8f0',
                borderColor: selectedForCompare ? '#38bdf8' : 'rgba(255,255,255,0.2)',
              }}
            >
              <Scale size={15} />
            </button>
          )}
        </div>

        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            background: 'linear-gradient(transparent, rgba(10,14,23,0.96))',
            padding: '28px 16px 12px 16px',
          }}
        >
          <h3 style={{ margin: 0, color: '#fff', fontSize: '1.12rem', textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}>
            {game.name}
          </h3>
        </div>
      </div>

      <div style={{ padding: '14px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {game.genres.slice(0, 2).map(g => (
            <span key={g} className="tag-pill">{translateGenre(g, locale)}</span>
          ))}
          {game.metrics.isPausable === true && (
            <span className="tag-pill" style={{ borderColor: 'rgba(52,211,153,0.4)', color: '#6ee7b7' }}>
              <PauseCircle size={11} /> {t.pauseBadge}
            </span>
          )}
        </div>

        {topReason && (
          <div style={{ fontSize: '0.82rem', lineHeight: 1.4, color: '#cbd5e1' }}>
            {topReason}
          </div>
        )}

        <div style={{ marginTop: 'auto', display: 'flex', gap: '8px', paddingTop: '4px' }}>
          <button
            type="button"
            className="glass-button active"
            style={{ flex: 1, padding: '8px 10px', fontSize: '0.86rem' }}
            onClick={() => onOpenDetails(game, recommendation)}
          >
            {t.details}
          </button>
          <button
            type="button"
            className="glass-button"
            style={{ padding: '8px 12px' }}
            onClick={() => onWatchTrailer(playableClip, trailerSearchUrl, game.name)}
            title={t.trailer}
            aria-label={t.trailer}
          >
            <Play size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
