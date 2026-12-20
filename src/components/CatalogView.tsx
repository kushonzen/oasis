import React, { useEffect, useState } from 'react';
import type { EnrichedGame, UserFeedbackType } from '../core/types.ts';
import {
  fetchCatalogPage,
  type CatalogSortOption,
  type DataSourceMode,
} from '../utils/api.ts';
import { GameCard } from './GameCard.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { getTranslations, translateGenre, type AppLocale } from '../utils/i18n.ts';
import { Search } from 'lucide-react';

interface Props {
  genres: string[];
  locale: AppLocale;
  dataMode: DataSourceMode;
  totalCatalogCount: number;
  favorites: number[];
  feedbackMap: Record<number, UserFeedbackType>;
  onOpenDetails: (game: EnrichedGame) => void;
  onWatchTrailer: (clipUrl: string | null, fallbackUrl: string | null, title: string) => void;
  onToggleFavorite: (gameId: number) => void;
  onFeedback: (gameId: number, type: UserFeedbackType) => void;
}

const PAGE_SIZE = 50;

export const CatalogView: React.FC<Props> = ({
  genres,
  locale,
  dataMode,
  totalCatalogCount,
  favorites,
  feedbackMap,
  onOpenDetails,
  onWatchTrailer,
  onToggleFavorite,
  onFeedback,
}) => {
  const t = getTranslations(locale);
  const [search, setSearch] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [pausableOnly, setPausableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('name');

  const [games, setGames] = useState<EnrichedGame[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Reset and fetch first page from server whenever query/filter/sort changes
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      fetchCatalogPage(
        {
          search,
          genre: selectedGenre,
          pausableOnly,
          sortBy,
          limit: PAGE_SIZE,
          offset: 0,
        },
        dataMode === 'backend_sqlite'
      ).then(res => {
        if (cancelled) return;
        setGames(res.games);
        setTotalFiltered(res.total);
        setHasMore(res.hasMore);
        setLoading(false);
      });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, selectedGenre, pausableOnly, sortBy, dataMode]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const res = await fetchCatalogPage(
      {
        search,
        genre: selectedGenre,
        pausableOnly,
        sortBy,
        limit: PAGE_SIZE,
        offset: games.length,
      },
      dataMode === 'backend_sqlite'
    );
    setGames(prev => {
      const seen = new Set(prev.map(g => g.id));
      const next = [...prev];
      for (const item of res.games) {
        if (!seen.has(item.id)) next.push(item);
      }
      return next;
    });
    setTotalFiltered(res.total);
    setHasMore(res.hasMore);
    setLoadingMore(false);
  };

  return (
    <div style={{ width: '100%', maxWidth: '1180px', margin: '0 auto' }}>
      <div className="glass-panel mb-6" style={{ position: 'relative', zIndex: 30 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              className="glass-input"
              style={{ paddingLeft: '36px' }}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <GlassSelect
            value={selectedGenre}
            placeholder={t.allGenres}
            options={[
              { value: '', label: t.allGenres },
              ...genres.map(g => ({ value: g, label: translateGenre(g, locale) })),
            ]}
            onChange={setSelectedGenre}
            style={{ flex: '0 1 190px' }}
          />

          <GlassSelect
            value={sortBy}
            options={[
              { value: 'name', label: t.sortName },
              { value: 'relaxing', label: t.sortRelaxing },
              { value: 'dynamism', label: t.sortDynamism },
              { value: 'atmospheric', label: t.sortAtmospheric },
              { value: 'completeness', label: t.sortCompleteness },
            ]}
            onChange={val => setSortBy(val as CatalogSortOption)}
            style={{ flex: '0 1 220px' }}
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', color: '#cbd5e1' }}>
            <input
              type="checkbox"
              checked={pausableOnly}
              onChange={e => setPausableOnly(e.target.checked)}
            />
            {t.pausableOnly}
          </label>
        </div>

        <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#94a3b8' }}>
          {t.shownPrefix}: <strong className="text-amber">{games.length}</strong> {t.ofFound}{' '}
          <strong className="text-amber">{totalFiltered}</strong> ({t.totalInDb}: {totalCatalogCount})
        </div>
      </div>

      {loading ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: '#cbd5e1' }}>
          {t.loadingCatalog}
        </div>
      ) : games.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: '#cbd5e1' }}>
          {t.noCatalogResults}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '20px', marginBottom: '24px' }}>
          {games.map(g => (
            <GameCard
              key={g.id}
              game={g}
              locale={locale}
              isFavorite={favorites.includes(g.id)}
              feedback={feedbackMap[g.id]}
              onOpenDetails={game => onOpenDetails(game)}
              onWatchTrailer={onWatchTrailer}
              onToggleFavorite={onToggleFavorite}
              onFeedback={onFeedback}
            />
          ))}
        </div>
      )}

      {!loading && hasMore && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '16px' }}>
          <button
            type="button"
            className="glass-button active"
            disabled={loadingMore}
            onClick={handleLoadMore}
          >
            {loadingMore ? t.loading : `${t.loadMore} ${Math.min(PAGE_SIZE, totalFiltered - games.length)}`}
          </button>
        </div>
      )}
    </div>
  );
};
