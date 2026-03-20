export type Platform = "PC" | "PS4" | "X1" | "SWITCH";

export type FriendConfig = {
  id: string;
  displayName: string;
  platform: Platform;
  /** In-game name for /bridge when uid omitted */
  player?: string;
  uid?: string;
};

export type PlayerMetrics = {
  level: number | null;
  rankScore: number | null;
  rankName: string | null;
  kills: number | null;
  damage: number | null;
  wins: number | null;
  gamesPlayed: number | null;
};

export type ScoreBreakdownPart = {
  key: string;
  label: string;
  /** 0–100 after cohort normalization */
  normalized: number | null;
  weight: number;
  contribution: number | null;
};

export type ScoreResult = {
  total: number;
  parts: ScoreBreakdownPart[];
};

export type RosterFriendResult = {
  friend: FriendConfig;
  ok: boolean;
  httpStatus?: number;
  error?: string;
  /** Raw JSON from Mozambique when ok */
  raw?: unknown;
  metrics: PlayerMetrics;
  score?: ScoreResult;
  fetchedAt: string;
  cacheHit: boolean;
};

export type RosterResponse = {
  updatedAt: string;
  results: RosterFriendResult[];
};
