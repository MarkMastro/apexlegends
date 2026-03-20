import { describe, expect, it } from "vitest";
import {
  performanceScoreParts,
  scoreGamesResponse,
  scoreOneMatchRecord,
  statsMapFromRows,
} from "./matchPerformance.ts";

describe("performanceScoreParts", () => {
  it("matches the documented linear formula", () => {
    const i = { K: 2, A: 1, N: 3, Rv: 1, Rs: 0, D: 1, DMG: 1500, W: 1 };
    const { total, parts } = performanceScoreParts(i);
    const manual = 10 * 2 + 7 * 1 + 4 * 3 + 6 * 1 + 8 * 0 - 6 * 1 + 1500 / 50 + 25 * 1;
    expect(parts.length).toBe(8);
    expect(total).toBe(Math.round(manual * 100) / 100);
  });
});

describe("scoreOneMatchRecord", () => {
  it("reads legacy tracker rows + legend + win from placement", () => {
    const raw = {
      eventType: "Game",
      timestamp: "2024-01-02T00:00:00Z",
      legendPlayed: { LegendName: "Bloodhound" },
      event: [
        { key: "kills", value: 5, name: "Kills" },
        { key: "assists", value: 2, name: "Assists" },
        { key: "knockdowns", value: 4, name: "Knocks" },
        { key: "revives", value: 1, name: "Revives" },
        { key: "respawns", value: 0, name: "Respawns" },
        { key: "deaths", value: 2, name: "Deaths" },
        { key: "damage", value: 2000, name: "Damage" },
      ],
      teamPlacement: 1,
    };
    const m = scoreOneMatchRecord(raw)!;
    expect(m.legend).toBe("Bloodhound");
    expect(m.inputs.W).toBe(1);
    expect(m.inputs.K).toBe(5);
    expect(m.score).toBeGreaterThan(0);
  });

  it("returns null for non-game events", () => {
    expect(scoreOneMatchRecord({ eventType: "Level", event: {} })).toBeNull();
  });
});

describe("scoreGamesResponse", () => {
  it("unwraps a data array wrapper", () => {
    const json = {
      data: [
        {
          legend: "Wraith",
          placement: 4,
          kills: 3,
          assists: 1,
          damage: 800,
          deaths: 1,
          knockdowns: 2,
        },
      ],
    };
    const scored = scoreGamesResponse(json);
    expect(scored.length).toBe(1);
    expect(scored[0]!.legend).toBe("Wraith");
    expect(scored[0]!.inputs.K).toBe(3);
  });
});

describe("statsMapFromRows", () => {
  it("indexes by key and by name", () => {
    const m = statsMapFromRows([{ key: "BR_KILLS", value: 10, name: "Kills" }]);
    expect(m.get("brkills")).toBe(10);
  });
});
