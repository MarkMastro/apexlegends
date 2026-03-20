import { describe, expect, it } from "vitest";
import { extractMetricsFromBridge } from "./metrics.ts";
import { scoreFullRoster, scorePlayerAgainstCohort } from "./score.ts";
import type { PlayerMetrics } from "./types.ts";

describe("scorePlayerAgainstCohort", () => {
  it("ranks higher metrics above lower in a toy cohort", () => {
    const rows = [
      {
        id: "a",
        metrics: {
          level: 100,
          rankScore: 1000,
          rankName: "Gold",
          kills: 1000,
          damage: 200000,
          wins: 10,
          gamesPlayed: 100,
        } satisfies PlayerMetrics,
      },
      {
        id: "b",
        metrics: {
          level: 50,
          rankScore: 500,
          rankName: "Silver",
          kills: 200,
          damage: 40000,
          wins: 2,
          gamesPlayed: 100,
        } satisfies PlayerMetrics,
      },
    ];

    const sa = scorePlayerAgainstCohort("a", rows);
    const sb = scorePlayerAgainstCohort("b", rows);
    expect(sa.total).toBeGreaterThan(sb.total);
  });

  it("scoreFullRoster covers all ids", () => {
    const rows = [
      { id: "x", metrics: { ...empty(), rankScore: 100 } },
      { id: "y", metrics: { ...empty(), rankScore: 200 } },
    ];
    const m = scoreFullRoster(rows);
    expect(m.size).toBe(2);
    expect(m.get("y")!.total).toBeGreaterThanOrEqual(m.get("x")!.total);
  });
});

describe("extractMetricsFromBridge", () => {
  it("reads global rank and sums BR trackers", () => {
    const raw = {
      global: { level: 250, rank: { rankScore: 12000, rankName: "Diamond" } },
      legends: {
        Bloodhound: {
          data: [
            { key: "BR_KILLS", value: 4000, metadata: { key: "BR_KILLS" } },
            { key: "BR_DAMAGE", value: 1200000, metadata: { key: "BR_DAMAGE" } },
          ],
        },
        Wraith: {
          data: [{ key: "BR_KILLS", value: 6000, metadata: { key: "BR_KILLS" } }],
        },
      },
    };

    const m = extractMetricsFromBridge(raw);
    expect(m.level).toBe(250);
    expect(m.rankScore).toBe(12000);
    expect(m.rankName).toBe("Diamond");
    expect(m.kills).toBe(10000);
    expect(m.damage).toBe(1200000);
  });
});

function empty(): PlayerMetrics {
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
