import {
  extractGamesArray,
  scoreOneMatchRecord,
  type ScoredMatch,
} from "./matchPerformance.ts";

export type FriendMatchTag = {
  friendId: string;
  displayName: string;
  platform: string;
  raw: unknown;
  scored: ScoredMatch;
};

/** Stable key so the same match lines up across players. */
export function extractMatchGroupKey(raw: unknown): string {
  if (!raw || typeof raw !== "object") {
    return `unk:${Math.random().toString(36).slice(2)}`;
  }
  const o = raw as Record<string, unknown>;
  const idKeys = [
    "matchId",
    "gameId",
    "matchGuid",
    "guid",
    "sessionId",
    "matchUID",
    "gameUID",
    "nucleusMatchId",
  ] as const;
  for (const k of idKeys) {
    const v = o[k];
    if (typeof v === "string" && v.length > 0) return `${k}:${v}`;
    if (typeof v === "number" && Number.isFinite(v)) return `${k}:${v}`;
  }

  const ts =
    (typeof o["timestamp"] === "string" && o["timestamp"]) ||
    (typeof o["startedAt"] === "string" && o["startedAt"]) ||
    (typeof o["matchStart"] === "string" && o["matchStart"]) ||
    (typeof o["start"] === "string" && o["start"]) ||
    null;
  if (ts) {
    const d = Date.parse(ts);
    if (!Number.isNaN(d)) return `ts:${d}`;
  }

  return `blob:${stableRawFallbackHash(o)}`;
}

function stableRawFallbackHash(o: Record<string, unknown>): string {
  const subset = {
    player: o["player"],
    uid: o["uid"],
    legendPlayed: o["legendPlayed"],
    eventType: o["eventType"],
    timestamp: o["timestamp"],
    matchStart: o["matchStart"],
  };
  const s = JSON.stringify(subset);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export type SquadHistoryGame = {
  groupKey: string;
  startedAt: string | null;
  squadPlacement: number | null;
  squadKills: number;
  squadDamage: number;
  champion: boolean;
  totalPerfScore: number;
  byFriend: Record<string, ScoredMatch | null>;
};

export type SquadRosterMeta = {
  id: string;
  displayName: string;
  platform: string;
  hasUid: boolean;
};

export type SquadHistoryResponse = {
  ok: boolean;
  fetchErrors?: Record<string, string>;
  friends: SquadRosterMeta[];
  games: SquadHistoryGame[];
  updatedAt: string;
};

export function tagGamesForFriend(
  friendId: string,
  displayName: string,
  platform: string,
  gamesJson: unknown,
): FriendMatchTag[] {
  const rows = extractGamesArray(gamesJson);
  const out: FriendMatchTag[] = [];
  for (const raw of rows) {
    const scored = scoreOneMatchRecord(raw);
    if (scored) {
      out.push({ friendId, displayName, platform, raw, scored });
    }
  }
  return out;
}

export function buildSquadHistoryGames(friendIds: string[], tags: FriendMatchTag[]): SquadHistoryGame[] {
  const groups = new Map<string, Map<string, ScoredMatch>>();

  for (const row of tags) {
    const gk = extractMatchGroupKey(row.raw);
    let m = groups.get(gk);
    if (!m) {
      m = new Map();
      groups.set(gk, m);
    }
    m.set(row.friendId, row.scored);
  }

  const games: SquadHistoryGame[] = [];

  for (const [groupKey, m] of groups) {
    const byFriend: Record<string, ScoredMatch | null> = {};
    for (const id of friendIds) {
      byFriend[id] = m.get(id) ?? null;
    }

    const cells = friendIds.map((id) => byFriend[id]).filter((c): c is ScoredMatch => c !== null);

    const startedAts = cells.map((c) => c.startedAt).filter((t): t is string => t != null && t.length > 0);
    const startedAt = startedAts.sort()[0] ?? null;

    const placements = cells.map((c) => c.placement).filter((p): p is number => p != null && p > 0);
    const squadPlacement = placements.length > 0 ? Math.min(...placements) : null;

    const squadKills = cells.reduce((s, c) => s + c.inputs.K, 0);
    const squadDamage = cells.reduce((s, c) => s + c.inputs.DMG, 0);
    const champion = cells.some((c) => c.inputs.W === 1);
    const totalPerfScore = Math.round(cells.reduce((s, c) => s + c.score, 0) * 100) / 100;

    games.push({
      groupKey,
      startedAt,
      squadPlacement,
      squadKills,
      squadDamage,
      champion,
      totalPerfScore,
      byFriend,
    });
  }

  games.sort((a, b) => {
    const ta = a.startedAt ? Date.parse(a.startedAt) : 0;
    const tb = b.startedAt ? Date.parse(b.startedAt) : 0;
    return tb - ta;
  });

  return games;
}
