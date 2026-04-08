import React from 'react';
import type { Game } from '../types';
import { Play } from 'lucide-react';

interface Props {
  game: Game;
  onWatchTrailer: (url: string) => void;
}

export const GameCard: React.FC<Props> = ({ game, onWatchTrailer }) => {
  return (
    <div className="glass-panel animate-fade-in" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0, height: '100%' }}>
      <div style={{ position: 'relative', height: '200px' }}>
        <img 
          src={game.background_image} 
          alt={game.name} 
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <div style={{ 
          position: 'absolute', bottom: 0, left: 0, right: 0, 
          background: 'linear-gradient(transparent, rgba(10,14,23,0.95))',
          padding: '24px 16px 12px 16px'
        }}>
          <h3 style={{ margin: 0, color: '#fff', fontSize: '1.25rem', textShadow: '0 2px 4px rgba(0,0,0,0.9)' }}>
            {game.name}
          </h3>
        </div>
      </div>
      
      <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '24px' }}>
          {game.genres.slice(0, 4).map(g => (
            <span key={g} style={{ fontSize: '0.75rem', padding: '4px 10px', background: 'rgba(255,255,255,0.08)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
              {g}
            </span>
          ))}
        </div>
        
        <div style={{ marginTop: 'auto', display: 'flex', gap: '12px' }}>
          {game.clip ? (
            <button 
              className="glass-button" 
              style={{ flex: 1, padding: '10px' }}
              onClick={() => onWatchTrailer(game.clip!)}
            >
              <Play size={16} /> Trailer
            </button>
          ) : (
            <div style={{ flex: 1, textAlign: 'center', color: '#94a3b8', fontSize: '0.9rem', padding: '10px', fontStyle: 'italic' }}>
              No trailer
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
