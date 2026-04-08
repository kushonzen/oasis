export type Atmosphere = 'morning' | 'day' | 'night';

export interface UserMetrics {
  energyLevel: number; // 1-5
  narrativeFocus: 'narrative' | 'gameplay';
  sessionDuration: number; // 1-5
  pausabilityRequired: boolean;
  socialInteraction: number; // 1 (solo), 2 (async), 3 (multi)
  physicalControl: number; // 1 (mouse/casual), 2 (controller), 3 (kbm full)
}

export interface Game {
  id: number;
  name: string;
  background_image: string;
  tags: string[];
  genres: string[];
  clip: string | null;
  slug: string; // Used to fetch trailer later if needed

  // Inferred Metrics
  energyLevel: number;
  narrativeFocus: 'narrative' | 'gameplay';
  sessionDuration: number;
  isPausable: boolean;
  socialInteraction: number;
  physicalControl: number;
  
  // Scoring
  penaltyScore?: number;
}
