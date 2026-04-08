import React, { useState, useEffect } from 'react';
import type { Atmosphere, UserMetrics, Game } from './types';
import { fetchGames } from './utils/api';
import { scoreGames } from './utils/algorithm';
import { AtmosphereSelector } from './components/AtmosphereSelector';
import { Questionnaire } from './components/Questionnaire';
import { Results } from './components/Results';
import { Flame } from 'lucide-react';
import './index.css'; // Make sure styles are imported

function App() {
  const [isIgnited, setIsIgnited] = useState(false);
  const [atmosphere, setAtmosphere] = useState<Atmosphere>('night');
  const [gamesDb, setGamesDb] = useState<Game[]>([]);
  
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<Game[] | null>(null);

  useEffect(() => {
    fetchGames().then(data => {
      setGamesDb(data);
    });
  }, []);

  const getBgPath = (atm: Atmosphere) => {
    switch(atm) {
      case 'morning': return '/assets/morning.png';
      case 'day': return '/assets/day.png';
      case 'night': return '/assets/night.png';
      default: return '/assets/night.png';
    }
  };

  const handleIgnite = () => {
    setIsIgnited(true);
  };

  const handleSearch = (metrics: UserMetrics) => {
    setIsSearching(true);
    setResults(null);
    
    setTimeout(() => {
      const topGames = scoreGames(gamesDb, metrics, atmosphere);
      setResults(topGames);
      setIsSearching(false);
    }, 2500);
  };

  const handleReset = () => {
    setResults(null);
  };

  return (
    <>
      {(['morning', 'day', 'night'] as Atmosphere[]).map(atm => (
         <div 
           key={atm}
           className={`bg-layer ${isIgnited && atmosphere === atm ? 'active' : ''}`}
           style={{ backgroundImage: `url(${getBgPath(atm)})` }}
         />
      ))}
      
      <div 
         className={`bg-layer ${!isIgnited ? 'active' : ''}`}
         style={{ backgroundColor: '#000' }}
      />

      <div style={{ position: 'relative', zIndex: 10, minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
        
        {!isIgnited ? (
          <div className="animate-fade-in delay-300">
             <button className="ignite-button" onClick={handleIgnite} style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
               <Flame size={32} /> Ignite
             </button>
          </div>
        ) : (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'fadeIn 1.5s ease forwards' }}>
            
            <h1 className="text-amber animate-fade-in delay-100" style={{ fontSize: '3rem', fontWeight: 300, letterSpacing: '0.2rem', marginBottom: '48px', textTransform: 'uppercase', textShadow: '0 0 20px rgba(245, 158, 11, 0.4)' }}>Oasis</h1>
            
            {!results && !isSearching ? (
              <>
                <AtmosphereSelector current={atmosphere} onChange={setAtmosphere} />
                <Questionnaire onSubmit={handleSearch} />
              </>
            ) : (
              <Results games={results || []} loading={isSearching} onReset={handleReset} />
            )}

          </div>
        )}

      </div>
    </>
  );
}

export default App;
