import { SCORE_WEIGHTS } from "./weights.ts";
import type { PlayerMetrics, ScoreBreakdownPart, ScoreResult } from "./types.ts";

type CohortRow = { id: string; metrics: PlayerMetrics };

function minMaxNormalize(values: number[], value: number | null): number | null {
  if (value === null || values.length === 0) return null;
  const finite = values.filter((n) => Number.isFinite(n));
  if (finite.length === 0) return null;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  if (max <= min) return 50;
  const t = (value - min) / (max - min);
  return Math.round(Math.max(0, Math.min(1, t)) * 100);
}

function safeDiv(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0) return null;
  return a / b;
}

export function buildDerived(metrics: PlayerMetrics): {
  kdProxy: number | null;
  damagePerGame: number | null;
  winRate: number | null;
} {
  const games = metrics.gamesPlayed;
  const kills = metrics.kills;
  const damage = metrics.damage;
  const wins = metrics.wins;

  const damagePerGame = safeDiv(damage, games);
  const winRate = safeDiv(wins, games);
  const kdProxy = safeDiv(kills, games);

  return { kdProxy, damagePerGame, winRate };
}

function cohortValues(rows: CohortRow[], pick: (m: PlayerMetrics) => number | null): number[] {
  return rows
    .map((r) => pick(r.metrics))
    .filter((n): n is number => n !== null && Number.isFinite(n));
}

/** Single combined 0–100 performance index with weighted sub-scores. */
export function scorePlayerAgainstCohort(playerId: string, rows: CohortRow[]): ScoreResult {
  const metricsById = new Map(rows.map((r) => [r.id, r.metrics]));
  const m = metricsById.get(playerId);
  if (!m) {
    return { total: 0, parts: [] };
  }

  const derived = buildDerived(m);

  const rankVals = cohortValues(rows, (x) => x.rankScore);
  const dmgPgVals = cohortValues(rows, (x) => buildDerived(x).damagePerGame);
  const kdVals = cohortValues(rows, (x) => buildDerived(x).kdProxy);
  const winVals = cohortValues(rows, (x) => buildDerived(x).winRate);
  const lvlVals = cohortValues(rows, (x) => x.level);

  const normRank = minMaxNormalize(rankVals, m.rankScore);
  const normDpg = minMaxNormalize(dmgPgVals, derived.damagePerGame);
  const normKd = minMaxNormalize(kdVals, derived.kdProxy);
  const normWin = minMaxNormalize(winVals, derived.winRate);
  const normLvl = minMaxNormalize(lvlVals, m.level);

  const rankedBlend =
    normRank !== null && normLvl !== null
      ? Math.round(normRank * 0.85 + normLvl * 0.15)
      : normRank ?? normLvl;

  const engagementBlend =
    normDpg !== null && normKd !== null
      ? Math.round(normDpg * 0.55 + normKd * 0.45)
      : normDpg ?? normKd;

  const parts: ScoreBreakdownPart[] = [];

  const addPart = (key: string, label: string, norm: number | null, weight: number) => {
    const contribution = norm === null ? null : Math.round((norm * weight) / 100 * 100) / 100;
    parts.push({ key, label, normalized: norm, weight, contribution });
  };

  addPart("ranked", "Ranked + level", rankedBlend, SCORE_WEIGHTS.ranked);
  addPart("engagement", "Damage / game + kills/game", engagementBlend, SCORE_WEIGHTS.engagement);
  addPart("consistency", "Win rate", normWin, SCORE_WEIGHTS.consistency);
  addPart("experience", "Account level", normLvl, SCORE_WEIGHTS.experience);

  const total = parts.reduce((acc, p) => acc + (p.contribution ?? 0), 0);
  const rounded = Math.round(total * 100) / 100;

  return { total: rounded, parts };
}

export function scoreFullRoster(rows: CohortRow[]): Map<string, ScoreResult> {
  const out = new Map<string, ScoreResult>();
  for (const r of rows) {
    out.set(r.id, scorePlayerAgainstCohort(r.id, rows));
  }
  return out;
}
