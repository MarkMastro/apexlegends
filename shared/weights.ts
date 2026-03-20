/** Category weights (should sum to 1 for intuitive 0–100 total scale). */
export const SCORE_WEIGHTS = {
  ranked: 0.35,
  engagement: 0.3,
  consistency: 0.2,
  experience: 0.15,
} as const;
