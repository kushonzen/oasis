import type { Game, UserMetrics, Atmosphere } from '../types';

interface AtmosphereBoosts {
  [key: string]: string[]; 
}

const boosts: Record<Atmosphere, AtmosphereBoosts> = {
  morning: { boost: ['relaxing', 'casual', 'puzzle', 'exploration', 'indie', 'family'] },
  day: { boost: ['atmospheric', 'story rich', 'mystery', 'adventure', 'strategy'] },
  night: { boost: ['dark fantasy', 'survival', 'rpg', 'horror', 'action', 'shooter'] },
};

export function scoreGames(games: Game[], user: UserMetrics, atmosphere: Atmosphere): Game[] {
  let candidates = games;
  if (user.pausabilityRequired) {
    candidates = candidates.filter(g => g.isPausable);
  }

  const wEnergy = 2.0;
  const wNarrative = 1.8;
  const wDuration = 1.0;
  const wSocial = 1.5;
  const wControl = 1.2;

  candidates.forEach(g => {
    let penalty = 0;

    penalty += wEnergy * Math.abs(g.energyLevel - user.energyLevel);

    const userNarrativeScore = user.narrativeFocus === 'narrative' ? 1 : 0;
    const gameNarrativeScore = g.narrativeFocus === 'narrative' ? 1 : 0;
    penalty += wNarrative * Math.abs(gameNarrativeScore - userNarrativeScore);

    penalty += wDuration * Math.abs(g.sessionDuration - user.sessionDuration);

    penalty += wSocial * Math.abs(g.socialInteraction - user.socialInteraction);

    penalty += wControl * Math.abs(g.physicalControl - user.physicalControl);

    const currentBoosts = boosts[atmosphere].boost;
    let atmosphereBonus = 0;
    
    currentBoosts.forEach(tag => {
      if (g.tags.includes(tag) || g.genres.includes(tag)) {
        atmosphereBonus += 0.5; 
      }
    });

    g.penaltyScore = Math.max(0, penalty - atmosphereBonus);
  });

  return candidates.sort((a, b) => (a.penaltyScore || 0) - (b.penaltyScore || 0)).slice(0, 3);
}
