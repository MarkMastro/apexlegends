import type { PlayerMetrics } from "./types.ts";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function readGlobalRank(body: Record<string, unknown>): {
  rankScore: number | null;
  rankName: string | null;
} {
  const g = body["global"];
  if (!g || typeof g !== "object") return { rankScore: null, rankName: null };
  const global = g as Record<string, unknown>;
  const r = global["rank"];
  if (!r || typeof r !== "object") return { rankScore: null, rankName: null };
  const rank = r as Record<string, unknown>;
  const rankScore = isNum(rank["rankScore"]) ? rank["rankScore"] : null;
  const rankName = typeof rank["rankName"] === "string" ? rank["rankName"] : null;
  return { rankScore, rankName };
}

function readGlobalLevel(body: Record<string, unknown>): number | null {
  const g = body["global"];
  if (!g || typeof g !== "object") return null;
  const level = (g as Record<string, unknown>)["level"];
  return isNum(level) ? level : null;
}

/** Sum tracker values across all legends’ `data` arrays when key matches. */
function sumTrackers(
  body: Record<string, unknown>,
  predicate: (metaKey: string) => boolean,
): number | null {
  const legends = body["legends"];
  if (!legends || typeof legends !== "object") return null;

  let sum = 0;
  let found = false;

  for (const entry of Object.values(legends as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const data = (entry as Record<string, unknown>)["data"];
    if (!Array.isArray(data)) continue;

    for (const row of data) {
      if (!row || typeof row !== "object") continue;
      const rec = row as Record<string, unknown>;
      const meta = rec["metadata"];
      const key =
        meta && typeof meta === "object" && typeof (meta as Record<string, unknown>)["key"] === "string"
          ? ((meta as Record<string, unknown>)["key"] as string)
          : typeof rec["key"] === "string"
            ? (rec["key"] as string)
            : "";
      if (!key || !predicate(key)) continue;
      const value = rec["value"];
      if (isNum(value)) {
        sum += value;
        found = true;
      }
    }
  }

  return found ? sum : null;
}

function killKey(k: string): boolean {
  const lower = k.toLowerCase();
  return (
    lower.includes("br_kills") ||
    lower === "kills" ||
    (lower.includes("kills") && lower.includes("br"))
  );
}

function damageKey(k: string): boolean {
  const lower = k.toLowerCase();
  return lower.includes("damage") && (lower.includes("br") || !lower.includes("arena"));
}

function winsKey(k: string): boolean {
  const lower = k.toLowerCase();
  return (
    lower.includes("wins") && (lower.includes("br") || lower === "wins" || lower.includes("placement"))
  );
}

function gamesKey(k: string): boolean {
  const lower = k.toLowerCase();
  return (
    (lower.includes("games") && lower.includes("played")) ||
    lower.includes("matches_played") ||
    lower === "gamesplayed"
  );
}

/**
 * Best-effort extraction from Mozambique `/bridge` JSON (shape varies by season/API).
 */
export function extractMetricsFromBridge(data: unknown): PlayerMetrics {
  if (!data || typeof data !== "object") {
    return emptyMetrics();
  }

  const body = data as Record<string, unknown>;

  if (typeof body["Error"] === "string") {
    return emptyMetrics();
  }

  const { rankScore, rankName } = readGlobalRank(body);
  const level = readGlobalLevel(body);

  const kills = sumTrackers(body, killKey);
  const damage = sumTrackers(body, damageKey);
  const wins = sumTrackers(body, winsKey);
  const gamesPlayed = sumTrackers(body, gamesKey);

  return { level, rankScore, rankName, kills, damage, wins, gamesPlayed };
}

function emptyMetrics(): PlayerMetrics {
  return {
    level: null,
    rankScore: null,
    rankName: null,
    kills: null,
    damage: null,
    wins: null,
    gamesPlayed: null,
  };
}
