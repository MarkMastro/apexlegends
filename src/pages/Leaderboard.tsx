import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { RosterResponse } from "@shared/types.ts";
import { fetchRoster } from "../api.ts";

function fmt(n: number | null): string {
  if (n === null) return "—";
  return n.toLocaleString();
}

export function Leaderboard() {
  const [data, setData] = useState<RosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await fetchRoster());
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
      <h1 className="h1">Squad leaderboard</h1>
      <p className="lede">
        Cohort-normalized score from rank, level, damage/game, kills/game, and win rate. Tune weights in{" "}
        <span className="mono">shared/weights.ts</span>.
      </p>

      <div className="row-actions">
        <Link className="btn" to="/squad-history">
          Squad match log
        </Link>
        <button type="button" className="btn btn-primary" onClick={() => void load()} disabled={loading}>
          {loading ? (
            <>
              <span className="spinner" aria-hidden />
              Refreshing…
            </>
          ) : (
            "Refresh roster"
          )}
        </button>
        {data ? (
          <span className="muted mono">
            Last roster fetch: {new Date(data.updatedAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      {err ? (
        <div className="error-box" role="alert">
          {err}
          <div className="muted" style={{ marginTop: "0.5rem" }}>
            If this mentions an API key, add <span className="mono">MOZAMBIQUE_API_KEY</span> to{" "}
            <span className="mono">.env</span> (see <span className="mono">.env.example</span>).
          </div>
        </div>
      ) : null}

      {loading && !data ? (
        <p className="muted">
          <span className="spinner" aria-hidden />
          Loading squad…
        </p>
      ) : null}

      {data ? (
        <div className="table-wrap">
          <table className="board">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Platform</th>
                <th className="mono">Score</th>
                <th className="mono">Rank</th>
                <th className="mono">Level</th>
                <th className="mono">Kills</th>
                <th className="mono">Damage</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((row, idx) => (
                <tr key={row.friend.id}>
                  <td>
                    <span className="rank-pill">{idx + 1}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.friend.displayName}</div>
                    <div className="muted mono" style={{ fontSize: "0.8rem" }}>
                      {row.friend.player ?? row.friend.uid ?? "—"}
                    </div>
                  </td>
                  <td>
                    <span className="badge">{row.friend.platform}</span>
                    {row.cacheHit ? (
                      <span className="badge ok" style={{ marginLeft: "0.35rem" }}>
                        cache
                      </span>
                    ) : null}
                    {!row.ok ? (
                      <span className="badge bad" style={{ marginLeft: "0.35rem" }}>
                        error
                      </span>
                    ) : null}
                  </td>
                  <td className="mono">
                    {row.ok ? <span className="score-pill">{row.score?.total.toFixed(1) ?? "—"}</span> : "—"}
                  </td>
                  <td className="mono">
                    {row.metrics.rankName ?? "—"}
                    {row.metrics.rankScore !== null ? (
                      <span className="muted" style={{ fontSize: "0.8rem" }}>
                        {" "}
                        ({fmt(row.metrics.rankScore)})
                      </span>
                    ) : null}
                  </td>
                  <td className="mono">{fmt(row.metrics.level)}</td>
                  <td className="mono">{fmt(row.metrics.kills)}</td>
                  <td className="mono">{fmt(row.metrics.damage)}</td>
                  <td>
                    <Link className="btn" to={`/player/${row.friend.id}`}>
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="muted" style={{ marginTop: "1.25rem", fontSize: "0.85rem" }}>
        Edit <span className="mono">friends.json</span> with real Origin / PSN / Xbox names (or UIDs). Initial requests are
        spaced ~2s to respect the upstream rate limit.
      </p>
    </div>
  );
}
