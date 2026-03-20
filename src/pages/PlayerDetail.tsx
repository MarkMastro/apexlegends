import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { MatchesResponse, ScoredMatch } from "@shared/matchPerformance.ts";
import type { RosterFriendResult } from "@shared/types.ts";
import { buildDerived } from "@shared/score.ts";
import { fetchMatches, fetchRoster } from "../api.ts";

function fmt(n: number | null): string {
  if (n === null) return "—";
  return n.toLocaleString();
}

export function PlayerDetail() {
  const { id } = useParams();
  const [row, setRow] = useState<RosterFriendResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const roster = await fetchRoster();
        if (cancelled) return;
        const found = roster.results.find((r) => r.friend.id === id) ?? null;
        if (!found) {
          setErr("That player id is not in friends.json.");
          setRow(null);
        } else {
          setRow(found);
        }
      } catch (e) {
        if (!cancelled) {
          setErr((e as Error).message);
          setRow(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const [matchData, setMatchData] = useState<MatchesResponse | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchErr, setMatchErr] = useState<string | null>(null);

  useEffect(() => {
    if (!row?.friend.uid) {
      setMatchData(null);
      setMatchErr(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setMatchLoading(true);
      setMatchErr(null);
      try {
        const m = await fetchMatches(row.friend.id, { limit: 40 });
        if (!cancelled) setMatchData(m);
      } catch (e) {
        if (!cancelled) {
          setMatchData(null);
          setMatchErr((e as Error).message);
        }
      } finally {
        if (!cancelled) setMatchLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [row?.friend.id, row?.friend.uid]);

  const derived = useMemo(() => (row ? buildDerived(row.metrics) : null), [row]);

  const breakdownTitle = (m: ScoredMatch) =>
    m.parts.map((p) => `${p.label}: ${p.value.toFixed(1)}`).join(" · ");

  if (loading) {
    return (
      <div className="panel">
        <p className="muted">
          <span className="spinner" aria-hidden />
          Loading…
        </p>
      </div>
    );
  }

  if (err || !row) {
    return (
      <div className="panel">
        <div className="error-box">{err ?? "Not found."}</div>
        <Link className="btn" to="/">
          Back
        </Link>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="row-actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 className="h1" style={{ marginBottom: "0.25rem" }}>
            {row.friend.displayName}
          </h1>
          <div className="muted mono">
            {row.friend.platform} · {row.friend.player ?? row.friend.uid}
          </div>
        </div>
        <Link className="btn" to="/">
          Back to board
        </Link>
      </div>

      {!row.ok ? (
        <div className="error-box" style={{ marginTop: "1rem" }}>
          Could not load stats{row.error ? `: ${row.error}` : ""}.
          {row.httpStatus === 429 ? (
            <div className="muted" style={{ marginTop: "0.5rem" }}>
              Rate limited by the upstream API — wait and refresh.
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid-stats">
        <div className="stat">
          <div className="k">Score (cohort)</div>
          <div className="v">{row.score ? row.score.total.toFixed(1) : "—"}</div>
        </div>
        <div className="stat">
          <div className="k">Rank</div>
          <div className="v" style={{ fontSize: "1rem" }}>
            {row.metrics.rankName ?? "—"}
          </div>
          <div className="muted mono" style={{ marginTop: "0.2rem", fontSize: "0.85rem" }}>
            {fmt(row.metrics.rankScore)} LP
          </div>
        </div>
        <div className="stat">
          <div className="k">Level</div>
          <div className="v">{fmt(row.metrics.level)}</div>
        </div>
        <div className="stat">
          <div className="k">Kills (BR trackers)</div>
          <div className="v">{fmt(row.metrics.kills)}</div>
        </div>
        <div className="stat">
          <div className="k">Damage</div>
          <div className="v">{fmt(row.metrics.damage)}</div>
        </div>
        <div className="stat">
          <div className="k">Wins</div>
          <div className="v">{fmt(row.metrics.wins)}</div>
        </div>
        <div className="stat">
          <div className="k">Games (tracked)</div>
          <div className="v">{fmt(row.metrics.gamesPlayed)}</div>
        </div>
        <div className="stat">
          <div className="k">DMG / game</div>
          <div className="v">
            {derived !== null && derived.damagePerGame !== null
              ? derived.damagePerGame.toFixed(0)
              : "—"}
          </div>
        </div>
        <div className="stat">
          <div className="k">Kills / game</div>
          <div className="v">
            {derived !== null && derived.kdProxy !== null ? derived.kdProxy.toFixed(2) : "—"}
          </div>
        </div>
        <div className="stat">
          <div className="k">Win rate</div>
          <div className="v">
            {derived !== null && derived.winRate !== null
              ? `${(derived.winRate * 100).toFixed(1)}%`
              : "—"}
          </div>
        </div>
      </div>

      {row.score ? (
        <div style={{ marginTop: "1rem" }}>
          <h2 className="h1" style={{ fontSize: "1.15rem" }}>
            Score breakdown
          </h2>
          <p className="lede" style={{ marginBottom: "0.5rem" }}>
            Each slice is 0–100 within your <span className="mono">friends.json</span> cohort, then multiplied by its
            weight.
          </p>
          <table className="score-table">
            <thead>
              <tr>
                <th>Factor</th>
                <th className="mono">Norm</th>
                <th className="mono">Weight</th>
                <th className="mono">Contribution</th>
              </tr>
            </thead>
            <tbody>
              {row.score.parts.map((p) => (
                <tr key={p.key}>
                  <td>{p.label}</td>
                  <td className="mono">{p.normalized === null ? "N/A" : p.normalized}</td>
                  <td className="mono">{p.weight}</td>
                  <td className="mono">{p.contribution === null ? "—" : p.contribution.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <section className="matches-section">
        <h2 className="h1" style={{ fontSize: "1.15rem", marginTop: "1.75rem" }}>
          Match performance score
        </h2>
        <p className="lede" style={{ marginBottom: "0.75rem" }}>
          Per game:{" "}
          <span className="mono">10K + 7A + 4N + 6Rv + 8Rs − 6D + DMG/50 + 25W</span>
          {matchLoading ? (
            <>
              {" "}
              <span className="spinner" aria-hidden />
            </>
          ) : null}
        </p>

        {!row.friend.uid ? (
          <p className="muted">Add a <span className="mono">uid</span> in friends.json to load match history.</p>
        ) : null}

        {matchErr ? <div className="error-box">{matchErr}</div> : null}

        {matchData && !matchData.ok ? (
          <div className="error-box" role="alert">
            Match history unavailable: {matchData.error ?? `HTTP ${matchData.httpStatus ?? "error"}`}
            <div className="muted" style={{ marginTop: "0.5rem" }}>
              The Mozambique <span className="mono">/games</span> API requires access/whitelisting and periodic{" "}
              <span className="mono">/bridge</span> polling per their docs. If you see a permission error, open a ticket
              on their Discord linked from the API portal.
            </div>
          </div>
        ) : null}

        {matchData?.ok && matchData.matches.length === 0 ? (
          <p className="muted">No matches returned yet (empty list or still collecting). Try again after playing.</p>
        ) : null}

        {matchData?.ok && matchData.matches.length > 0 ? (
          <div className="table-wrap matches-table-wrap">
            <table className="board matches-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Legend</th>
                  <th className="mono">Plc</th>
                  <th className="mono">K</th>
                  <th className="mono">A</th>
                  <th className="mono">N</th>
                  <th className="mono">Rv</th>
                  <th className="mono">Rs</th>
                  <th className="mono">D</th>
                  <th className="mono">DMG</th>
                  <th className="mono">W</th>
                  <th className="mono">Score</th>
                </tr>
              </thead>
              <tbody>
                {matchData.matches.map((m, i) => (
                  <tr key={`${m.startedAt ?? i}-${i}`}>
                    <td className="mono" style={{ whiteSpace: "nowrap", fontSize: "0.82rem" }}>
                      {m.startedAt ? new Date(m.startedAt).toLocaleString() : "—"}
                    </td>
                    <td>{m.legend ?? "—"}</td>
                    <td className="mono">{m.placement ?? "—"}</td>
                    <td className="mono">{m.inputs.K}</td>
                    <td className="mono">{m.inputs.A}</td>
                    <td className="mono">{m.inputs.N}</td>
                    <td className="mono">{m.inputs.Rv}</td>
                    <td className="mono">{m.inputs.Rs}</td>
                    <td className="mono">{m.inputs.D}</td>
                    <td className="mono">{Math.round(m.inputs.DMG)}</td>
                    <td className="mono">{m.inputs.W}</td>
                    <td className="mono">
                      <span title={breakdownTitle(m)} className="score-pill">
                        {m.score.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {matchData?.ok && matchData.matches.some((m) => m.notes.length) ? (
          <p className="muted" style={{ marginTop: "0.75rem", fontSize: "0.8rem" }}>
            Some rows used defaults for missing fields (see server/parser notes). Raw payloads vary by API version.
          </p>
        ) : null}
      </section>

      <p className="muted" style={{ marginTop: "1.25rem", fontSize: "0.82rem" }}>
        Fetched {new Date(row.fetchedAt).toLocaleString()}
        {row.cacheHit ? " (served from server cache)" : ""}.
        {matchData ? (
          <>
            {" "}
            Matches API {new Date(matchData.fetchedAt).toLocaleString()}
            {matchData.cacheHit ? " (cached)" : ""}.
          </>
        ) : null}
      </p>
    </div>
  );
}
