import fs from 'fs';
import path from 'path';

const API_KEY = '21fb9be15a5441e092766ac53e193dfc';
const BASE_URL = `https://api.rawg.io/api/games?key=${API_KEY}&page_size=40`;

function mapRawgToGame(game) {
  const tags = game.tags ? game.tags.map(t => t.name.toLowerCase()) : [];
  const genres = game.genres ? game.genres.map(g => g.name.toLowerCase()) : [];

  let socialInteraction = 1;
  if (tags.includes('multiplayer') || tags.includes('massively multiplayer') || genres.includes('massively multiplayer')) socialInteraction = 3;
  else if (tags.includes('local co-op') || tags.includes('co-op') || tags.includes('online co-op')) socialInteraction = 2;

  const isPausable = socialInteraction === 1;

  let energyLevel = 3;
  if (genres.includes('action') || genres.includes('shooter') || genres.includes('fighting')) energyLevel = 5;
  else if (genres.includes('racing') || genres.includes('platformer')) energyLevel = 4;
  else if (genres.includes('rpg') || genres.includes('strategy')) energyLevel = 3;
  else if (tags.includes('relaxing') || genres.includes('puzzle') || genres.includes('casual')) energyLevel = 1;

  let narrativeFocus = 'gameplay';
  if (tags.includes('story rich') || tags.includes('visual novel') || genres.includes('rpg') || genres.includes('adventure')) {
    narrativeFocus = 'narrative';
  }

  let sessionDuration = 3;
  if (genres.includes('rpg') || tags.includes('open world')) sessionDuration = 5;
  else if (genres.includes('strategy') || genres.includes('simulation')) sessionDuration = 4;
  else if (genres.includes('casual') || genres.includes('puzzle') || tags.includes('short')) sessionDuration = 1;
  else if (genres.includes('indie')) sessionDuration = 2;

  let physicalControl = 3;
  if (genres.includes('casual') || tags.includes('point & click') || genres.includes('puzzle')) physicalControl = 1;
  else if (genres.includes('racing') || genres.includes('fighting') || genres.includes('platformer')) physicalControl = 2;

  return {
    id: game.id,
    name: game.name,
    background_image: game.background_image || '',
    tags,
    genres,
    clip: game.clip ? game.clip.clip : null,
    slug: game.slug,
    energyLevel,
    narrativeFocus,
    sessionDuration,
    isPausable,
    socialInteraction,
    physicalControl
  };
}

async function fetchGames() {
  const allGames = [];
  try {
    for (let batch = 0; batch < 5; batch++) {
      const promises = [];
      for (let i = 1; i <= 5; i++) {
        const page = batch * 5 + i;
        console.log(`Fetching page ${page}...`);
        promises.push(fetch(`${BASE_URL}&page=${page}`).then(r => r.json()));
      }
      const results = await Promise.all(promises);
      
      for (const data of results) {
        if (data && data.results) {
          allGames.push(...data.results.map(mapRawgToGame));
        }
      }
    }
    
    const outputPath = path.resolve('src', 'data', 'games.json');
    fs.writeFileSync(outputPath, JSON.stringify(allGames, null, 2));
    console.log(`Successfully mapped and saved ${allGames.length} games to ${outputPath}`);
  } catch (error) {
    console.error('Failed to fetch games:', error);
  }
}

fetchGames();
