/**
 * Per-match performance: 10K + 7A + 4N + 6Rv + 8Rs - 6D + DMG/50 + 25W
 * K kills, A assists, N knocks, Rv revives, Rs respawns, D deaths, DMG damage, W win (0/1).
 */

export type MatchPerformanceInputs = {
  K: number;
  A: number;
  N: number;
  Rv: number;
  Rs: number;
  D: number;
  DMG: number;
  /** 0 or 1 */
  W: number;
};

export type PerformancePart = { label: string; value: number };

export type ScoredMatch = {
  legend: string | null;
  mode: string | null;
  startedAt: string | null;
  durationSec: number | null;
  placement: number | null;
  inputs: MatchPerformanceInputs;
  score: number;
  parts: PerformancePart[];
  /** Parsing notes (e.g. missing fields defaulted to 0). */
  notes: string[];
};

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function normKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

/** Merge stats from tracker-style rows (legacy history + some /games payloads). */
export function statsMapFromRows(rows: unknown[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const value = num(r["value"]);
    if (value === null) continue;
    const keyRaw = typeof r["key"] === "string" ? r["key"] : "";
    const nameRaw = typeof r["name"] === "string" ? r["name"] : "";
    if (keyRaw) m.set(normKey(keyRaw), value);
    if (nameRaw) m.set(normKey(nameRaw), value);
  }
  return m;
}

function mapGet(m: Map<string, number>, aliases: string[]): number {
  for (const a of aliases) {
    const v = m.get(normKey(a));
    if (v !== undefined && Number.isFinite(v)) return v;
  }
  return 0;
}

function pickFromFlat(obj: Record<string, unknown>, aliases: string[]): number {
  for (const key of Object.keys(obj)) {
    const nk = normKey(key);
    for (const a of aliases) {
      if (nk === normKey(a)) {
        const v = num(obj[key]);
        if (v !== null) return v;
      }
    }
  }
  return 0;
}

function winFromRecord(obj: Record<string, unknown>, statMap: Map<string, number>): number {
  const winKeys = ["win", "won", "victory", "iswin"];
  for (const k of Object.keys(obj)) {
    if (winKeys.includes(normKey(k))) {
      const v = obj[k];
      if (v === true || v === 1 || v === "1") return 1;
      if (v === false || v === 0 || v === "0") return 0;
    }
  }
  if (mapGet(statMap, ["win", "victory"]) >= 1) return 1;

  const placeAliases = ["placement", "teamplacement", "squadplaced", "rank", "teammatesplacement"];
  for (const a of placeAliases) {
    const v = pickFromFlat(obj, [a]) || mapGet(statMap, [a]);
    if (v === 1) return 1;
  }
  return 0;
}

function placementFromRecord(obj: Record<string, unknown>, statMap: Map<string, number>): number | null {
  const v =
    pickFromFlat(obj, ["placement", "teamplacement", "squadplaced", "teamPlacement"]) ||
    mapGet(statMap, ["placement", "teamplacement", "rank"]);
  if (v > 0) return Math.round(v);
  return null;
}

export function performanceScoreParts(i: MatchPerformanceInputs): { parts: PerformancePart[]; total: number } {
  const parts: PerformancePart[] = [
    { label: "10×K", value: 10 * i.K },
    { label: "7×A", value: 7 * i.A },
    { label: "4×N", value: 4 * i.N },
    { label: "6×Rv", value: 6 * i.Rv },
    { label: "8×Rs", value: 8 * i.Rs },
    { label: "−6×D", value: -6 * i.D },
    { label: "DMG÷50", value: i.DMG / 50 },
    { label: "25×W", value: 25 * i.W },
  ];
  const total = Math.round(parts.reduce((s, p) => s + p.value, 0) * 100) / 100;
  return { parts, total };
}

function buildInputs(statMap: Map<string, number>, notes: string[]): MatchPerformanceInputs {
  const aliases = {
    K: ["kills", "kill", "br_kills"],
    A: ["assists", "assist", "br_assists"],
    N: ["knockdowns", "knockdown", "knocks", "downs", "enemiesknockeddown", "br_knockdowns"],
    Rv: ["revives", "revive", "teamrevives", "br_revives"],
    Rs: ["respawns", "respawn", "redeploys", "timesredeployed", "bannerrespawns"],
    D: ["deaths", "death", "br_deaths"],
    DMG: ["damage", "damages", "damagedealt", "br_damage", "dmg"],
  } as const;

  const K = mapGet(statMap, aliases.K);
  const A = mapGet(statMap, aliases.A);
  const N = mapGet(statMap, aliases.N);
  const Rv = mapGet(statMap, aliases.Rv);
  const Rs = mapGet(statMap, aliases.Rs);
  let D = mapGet(statMap, aliases.D);
  const DMG = mapGet(statMap, aliases.DMG);

  if (D === 0 && !statMapHasAny(statMap, aliases.D)) {
    notes.push("deaths not in payload (treated as 0)");
  }
  if (Rs === 0 && !statMapHasAny(statMap, aliases.Rs)) {
    notes.push("respawns not in payload (treated as 0)");
  }

  return { K, A, N, Rv, Rs, D, DMG, W: 0 };
}

function statMapHasAny(m: Map<string, number>, aliases: string[]): boolean {
  return aliases.some((a) => m.has(normKey(a)));
}

function legendFromUnknown(obj: Record<string, unknown>): string | null {
  const lp = obj["legendPlayed"];
  if (lp && typeof lp === "object" && typeof (lp as Record<string, unknown>)["LegendName"] === "string") {
    return (lp as Record<string, unknown>)["LegendName"] as string;
  }
  for (const key of ["legend", "legendName", "character", "selectedLegend"]) {
    const v = obj[key];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

/** Flatten one API record into stats map + merge notes. */
function collectStatsFromRecord(obj: Record<string, unknown>, notes: string[]): Map<string, number> {
  const merged = new Map<string, number>();

  const event = obj["event"];
  if (Array.isArray(event)) {
    const fromArr = statsMapFromRows(event);
    for (const [k, v] of fromArr) merged.set(k, v);
  }

  const stats = obj["stats"];
  if (Array.isArray(stats)) {
    const fromArr = statsMapFromRows(stats);
    for (const [k, v] of fromArr) merged.set(k, v);
  }

  const nested = obj["playerStats"] ?? obj["combat"];
  if (nested && typeof nested === "object") {
    for (const [k, v] of Object.entries(nested as Record<string, unknown>)) {
      const n = num(v);
      if (n !== null) merged.set(normKey(k), n);
    }
  }

  const aliasGroups = [
    ["kills", "kill", "br_kills"],
    ["assists", "assist"],
    ["knockdowns", "knocks"],
    ["revives", "revive"],
    ["respawns", "respawn"],
    ["deaths", "death"],
    ["damage", "damagedealt", "dmg"],
  ] as const;
  for (const group of aliasGroups) {
    const v = pickFromFlat(obj, [...group]);
    if (v > 0) merged.set(normKey(group[0]), v);
  }

  return merged;
}

export function scoreOneMatchRecord(raw: unknown): ScoredMatch | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const notes: string[] = [];

  const statMap = collectStatsFromRecord(obj, notes);
  const inputs = buildInputs(statMap, notes);
  inputs.W = winFromRecord(obj, statMap);
  if (inputs.W === 0) {
    const p = placementFromRecord(obj, statMap);
    if (p === 1) inputs.W = 1;
  }

  const legend = legendFromUnknown(obj);
  const startedAt =
    typeof obj["timestamp"] === "string"
      ? obj["timestamp"]
      : typeof obj["start"] === "string"
        ? obj["start"]
        : typeof obj["matchStart"] === "string"
          ? obj["matchStart"]
          : typeof obj["startedAt"] === "string"
            ? obj["startedAt"]
            : null;

  const mode =
    typeof obj["mode"] === "string"
      ? obj["mode"]
      : typeof obj["gameMode"] === "string"
        ? obj["gameMode"]
        : typeof obj["eventType"] === "string" && obj["eventType"] !== "Game"
          ? String(obj["eventType"])
          : null;

  let durationSec: number | null = num(obj["gameLength"]) ?? num(obj["duration"]) ?? num(obj["durationSeconds"]);
  if (typeof obj["gameLength"] === "string" && /^\d+$/.test(obj["gameLength"])) {
    durationSec = Number(obj["gameLength"]);
  }

  const placement = placementFromRecord(obj, statMap);

  const { parts, total } = performanceScoreParts(inputs);

  if (obj["eventType"] === "Level" || obj["eventType"] === "Session") {
    return null;
  }

  return {
    legend,
    mode,
    startedAt,
    durationSec,
    placement,
    inputs,
    score: total,
    parts,
    notes,
  };
}

export function extractGamesArray(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    const o = json as Record<string, unknown>;
    for (const key of ["data", "games", "matches", "results", "events", "history"]) {
      const v = o[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

export type MatchesResponse = {
  ok: boolean;
  error?: string;
  httpStatus?: number;
  friendId: string;
  uid: string;
  platform: string;
  fetchedAt: string;
  cacheHit: boolean;
  matches: ScoredMatch[];
};

export function scoreGamesResponse(json: unknown): ScoredMatch[] {
  const rows = extractGamesArray(json);
  const out: ScoredMatch[] = [];
  for (const row of rows) {
    const s = scoreOneMatchRecord(row);
    if (s) out.push(s);
  }
  return out;
}
