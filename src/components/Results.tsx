import React, { useState } from 'react';
import type { Game } from '../types';
import { GameCard } from './GameCard';
import { TrailerModal } from './TrailerModal';
import { Flame } from 'lucide-react';

interface Props {
  games: Game[];
  loading: boolean;
  onReset: () => void;
}

export const Results: React.FC<Props> = ({ games, loading, onReset }) => {
  const [activeClip, setActiveClip] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 32px', maxWidth: '400px', margin: '0 auto' }}>
        <Flame size={64} className="text-amber" style={{ animation: 'pulse 1.5s infinite' }} />
        <style>{`
          @keyframes pulse {
            0% { transform: scale(0.95); opacity: 0.8; }
            50% { transform: scale(1.1); opacity: 1; filter: drop-shadow(0 0 20px rgba(245,158,11,0.6)); }
            100% { transform: scale(0.95); opacity: 0.8; }
          }
        `}</style>
        <p className="text-muted mt-4 animate-fade-in" style={{ marginTop: '24px', fontSize: '1.2rem', letterSpacing: '0.05em' }}>Forging your destiny...</p>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: '1100px', margin: '0 auto' }}>
      <h2 className="text-xl font-bold mb-6 text-amber text-center animate-fade-in" style={{ fontSize: '2rem', marginBottom: '40px', letterSpacing: '0.05em' }}>Destined Journeys</h2>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '32px', marginBottom: '48px' }}>
        {games.map((g, idx) => (
           <div key={g.id} className={`delay-${(idx + 1) * 100}`}>
              <GameCard game={g} onWatchTrailer={setActiveClip} />
           </div>
        ))}
      </div>

      <div style={{ textAlign: 'center' }}>
        <button className="glass-button animate-fade-in delay-300" onClick={onReset} style={{ padding: '16px 48px', fontSize: '1.2rem' }}>
          Seek Another Path
        </button>
      </div>

      {activeClip && <TrailerModal clipUrl={activeClip} onClose={() => setActiveClip(null)} />}
    </div>
  );
};
