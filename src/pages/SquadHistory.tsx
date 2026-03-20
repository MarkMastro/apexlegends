import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ScoredMatch } from "@shared/matchPerformance.ts";
import type { SquadHistoryResponse } from "@shared/squadHistory.ts";
import { fetchSquadHistory } from "../api.ts";

function fmtDur(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function breakdownTitle(m: ScoredMatch): string {
  return m.parts.map((p) => `${p.label}: ${p.value.toFixed(1)}`).join(" · ");
}

export function SquadHistory() {
  const [data, setData] = useState<SquadHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await fetchSquadHistory({ limit: 40 }));
    } catch (e) {
      setErr((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="panel">
      <div className="row-actions" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="h1">Squad match log</h1>
          <p className="lede" style={{ marginBottom: 0 }}>
            One row per match: your friends side by side (grouped by match id or start time). Performance score uses{" "}
            <span className="mono">10K + 7A + 4N + 6Rv + 8Rs − 6D + DMG/50 + 25W</span>.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Link className="btn" to="/">
            Leaderboard
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => void load()} disabled={loading}>
            {loading ? (
              <>
                <span className="spinner" aria-hidden />
                Loading…
              </>
            ) : (
              "Refresh"
            )}
          </button>
        </div>
      </div>

      {err ? (
        <div className="error-box" role="alert">
          {err}
        </div>
      ) : null}

      {data?.fetchErrors ? (
        <div className="error-box" style={{ marginTop: "0.75rem" }} role="alert">
          Some players could not load match history:
          <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem" }}>
            {Object.entries(data.fetchErrors).map(([id, msg]) => (
              <li key={id}>
                <span className="mono">{id}</span>: {msg}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {loading && !data ? (
        <p className="muted" style={{ marginTop: "1rem" }}>
          <span className="spinner" aria-hidden />
          Fetching games for each UID (rate-limited)…
        </p>
      ) : null}

      {data && data.games.length === 0 ? (
        <p className="muted" style={{ marginTop: "1rem" }}>
          No games to show yet. Ensure everyone has a <span className="mono">uid</span> and your API key can access{" "}
          <span className="mono">/games</span>.
        </p>
      ) : null}

      {data
        ? data.games.map((game, gameIdx) => (
            <article key={game.groupKey} className="squad-game-panel">
              <header className="squad-game-head">
                <div>
                  <div className="squad-game-label mono">Game {gameIdx + 1}</div>
                  <div className="squad-game-when">
                    {game.startedAt ? new Date(game.startedAt).toLocaleString() : "Unknown time"}
                  </div>
                </div>
                <div className="squad-game-badges">
                  {game.champion ? <span className="champions-pill">Champions</span> : null}
                  {game.squadPlacement != null ? (
                    <span className="placement-pill">Squad #{game.squadPlacement}</span>
                  ) : null}
                  <span className="muted pill-outline mono">Kills {game.squadKills}</span>
                  <span className="muted pill-outline mono">DMG {Math.round(game.squadDamage)}</span>
                  <span className="pill-outline mono score-pill">Σ perf {game.totalPerfScore.toFixed(1)}</span>
                </div>
              </header>

              <div className="squad-player-grid">
                {data.friends.map((f) => {
                  const cell = game.byFriend[f.id];
                  return (
                    <div key={f.id} className="squad-player-card">
                      <div className="squad-player-name">{f.displayName}</div>
                      {!f.hasUid ? (
                        <p className="muted missing-slot">Add uid in friends.json</p>
                      ) : !cell ? (
                        <p className="muted missing-slot">No row for this match</p>
                      ) : (
                        <>
                          <div className="squad-legend">{cell.legend ?? "—"}</div>
                          <ul className="squad-stat-lines">
                            <li>
                              <span className="lbl">K / A / N</span>
                              <span className="mono val">
                                {cell.inputs.K} / {cell.inputs.A} / {cell.inputs.N}
                              </span>
                            </li>
                            <li>
                              <span className="lbl">Damage</span>
                              <span className="mono val">{Math.round(cell.inputs.DMG).toLocaleString()}</span>
                            </li>
                            <li>
                              <span className="lbl">Survival</span>
                              <span className="mono val">{fmtDur(cell.durationSec)}</span>
                            </li>
                            <li>
                              <span className="lbl">Revives</span>
                              <span className="mono val">{cell.inputs.Rv}</span>
                            </li>
                            <li>
                              <span className="lbl">Respawns</span>
                              <span className="mono val">{cell.inputs.Rs}</span>
                            </li>
                            <li>
                              <span className="lbl">Deaths</span>
                              <span className="mono val">{cell.inputs.D}</span>
                            </li>
                            <li>
                              <span className="lbl">Win</span>
                              <span className="mono val">{cell.inputs.W ? "Yes" : "No"}</span>
                            </li>
                          </ul>
                          <div className="squad-perf" title={breakdownTitle(cell)}>
                            Perf score <span className="score-pill">{cell.score.toFixed(1)}</span>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          ))
        : null}

      {data ? (
        <p className="muted" style={{ marginTop: "1.25rem", fontSize: "0.82rem" }}>
          Updated {new Date(data.updatedAt).toLocaleString()}. Matches are merged by id when the API provides it;
          otherwise by identical start timestamps (very close games can theoretically collide).
        </p>
      ) : null}
    </div>
  );
}
