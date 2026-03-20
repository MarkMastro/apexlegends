import { describe, expect, it } from "vitest";
import { buildSquadHistoryGames, extractMatchGroupKey, tagGamesForFriend } from "./squadHistory.ts";

describe("extractMatchGroupKey", () => {
  it("uses match id when present", () => {
    expect(extractMatchGroupKey({ matchId: "abc-123", timestamp: "2020-01-01T00:00:00Z" })).toBe(
      "matchId:abc-123",
    );
  });

  it("falls back to parsed timestamp", () => {
    const ts = "2024-06-15T12:30:45.000Z";
    expect(extractMatchGroupKey({ timestamp: ts })).toBe(`ts:${Date.parse(ts)}`);
  });
});

describe("buildSquadHistoryGames", () => {
  it("aligns two squadmates on the same match id", () => {
    const a = tagGamesForFriend("a", "A", "PS4", {
      data: [
        {
          matchId: "m1",
          timestamp: "2024-01-01T00:00:00Z",
          legendPlayed: { LegendName: "Wraith" },
          event: [
            { key: "kills", value: 3 },
            { key: "assists", value: 1 },
            { key: "knockdowns", value: 2 },
            { key: "damage", value: 500 },
            { key: "deaths", value: 0 },
            { key: "revives", value: 1 },
            { key: "respawns", value: 0 },
          ],
          teamPlacement: 1,
        },
      ],
    });
    const b = tagGamesForFriend("b", "B", "PS4", {
      data: [
        {
          matchId: "m1",
          timestamp: "2024-01-01T00:00:00Z",
          legendPlayed: { LegendName: "Bloodhound" },
          event: [
            { key: "kills", value: 2 },
            { key: "assists", value: 2 },
            { key: "knockdowns", value: 1 },
            { key: "damage", value: 400 },
            { key: "deaths", value: 0 },
            { key: "revives", value: 0 },
            { key: "respawns", value: 0 },
          ],
          teamPlacement: 1,
        },
      ],
    });

    const games = buildSquadHistoryGames(["a", "b"], [...a, ...b]);
    expect(games.length).toBe(1);
    expect(games[0]!.squadKills).toBe(5);
    expect(games[0]!.champion).toBe(true);
    expect(games[0]!.byFriend.a?.legend).toBe("Wraith");
    expect(games[0]!.byFriend.b?.legend).toBe("Bloodhound");
  });
});
