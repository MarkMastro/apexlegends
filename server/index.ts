import "dotenv/config";
import cors from "cors";
import express from "express";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extractMetricsFromBridge } from "../shared/metrics.ts";
import { scoreFullRoster } from "../shared/score.ts";
import type { RosterFriendResult } from "../shared/types.ts";
import { TtlCache } from "./cache.ts";
import { assertFriendQueryable, loadFriends } from "./friends.ts";
import { scoreGamesResponse } from "../shared/matchPerformance.ts";
import { buildSquadHistoryGames, tagGamesForFriend } from "../shared/squadHistory.ts";
import { fetchBridge, fetchGames, readApiError } from "./mozambique.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = join(__dirname, "..");

function apiKey(): string {
  const key =
    process.env.MOZAMBIQUE_API_KEY?.trim() ||
    process.env.API_KEY?.trim() ||
    process.env.api_key?.trim();
  if (!key) {
    throw new Error("Set MOZAMBIQUE_API_KEY in .env (see .env.example)");
  }
  return key;
}

function staggerMs(): number {
  const raw = process.env.ROSTER_STAGGER_MS;
  const n = raw ? Number(raw) : 2100;
  return Number.isFinite(n) && n > 0 ? n : 2100;
}

function cacheTtlMs(): number {
  const raw = process.env.CACHE_TTL_SECONDS;
  const n = raw ? Number(raw) : 120;
  const sec = Number.isFinite(n) && n > 0 ? n : 120;
  return sec * 1000;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function cacheKey(platform: string, uid?: string, player?: string): string {
  return `${platform}:${uid ?? `name:${player ?? ""}`}`;
}

const app = express();
app.use(cors());
app.use(express.json());

const bridgeCache = new TtlCache<{ json: unknown; fetchedAt: string }>(cacheTtlMs());
const gamesCache = new TtlCache<{ json: unknown; fetchedAt: string }>(
  Math.min(cacheTtlMs(), 90_000),
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/roster", async (_req, res) => {
  let key: string;
  try {
    key = apiKey();
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
    return;
  }

  const friends = loadFriends(projectRoot);
  const delay = staggerMs();
  const results: RosterFriendResult[] = [];

  for (let i = 0; i < friends.length; i++) {
    const f = friends[i];
    try {
      assertFriendQueryable(f);
    } catch (e) {
      results.push({
        friend: f,
        ok: false,
        error: (e as Error).message,
        metrics: extractMetricsFromBridge(null),
        fetchedAt: new Date().toISOString(),
        cacheHit: false,
      });
      continue;
    }

    const ck = cacheKey(f.platform, f.uid, f.player);
    const hit = bridgeCache.get(ck);
    if (hit) {
      const metrics = extractMetricsFromBridge(hit.json);
      results.push({
        friend: f,
        ok: !readApiError(hit.json),
        raw: hit.json,
        metrics,
        fetchedAt: hit.fetchedAt,
        cacheHit: true,
      });
      continue;
    }

    if (i > 0) await sleep(delay);

    const bridge = await fetchBridge(
      key,
      f.uid ? { platform: f.platform, uid: f.uid } : { platform: f.platform, player: f.player! },
    );

    const err = readApiError(bridge.json);
    const fetchedAt = new Date().toISOString();
    if (bridge.ok && !err) {
      bridgeCache.set(ck, { json: bridge.json, fetchedAt });
    }

    results.push({
      friend: f,
      ok: bridge.ok && !err,
      httpStatus: bridge.status,
      error: err ?? (bridge.ok ? undefined : `HTTP ${bridge.status}`),
      raw: bridge.json,
      metrics: extractMetricsFromBridge(bridge.json),
      fetchedAt,
      cacheHit: false,
    });
  }

  const cohortRows = results
    .filter((r) => r.ok)
    .map((r) => ({ id: r.friend.id, metrics: r.metrics }));

  const scores = scoreFullRoster(cohortRows);
  for (const row of results) {
    if (row.ok) {
      row.score = scores.get(row.friend.id);
    }
  }

  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (b.score?.total ?? 0) - (a.score?.total ?? 0);
  });

  res.json({ updatedAt: new Date().toISOString(), results });
});

app.get("/api/stats", async (req, res) => {
  let key: string;
  try {
    key = apiKey();
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
    return;
  }

  const platform = typeof req.query.platform === "string" ? req.query.platform : undefined;
  const uid = typeof req.query.uid === "string" ? req.query.uid : undefined;
  const player = typeof req.query.player === "string" ? req.query.player : undefined;

  if (!platform || (!uid && !player)) {
    res.status(400).json({ error: "Provide platform and (uid or player)" });
    return;
  }

  const ck = cacheKey(platform, uid, player);
  const hit = bridgeCache.get(ck);
  if (hit) {
    const metrics = extractMetricsFromBridge(hit.json);
    res.json({
      ok: !readApiError(hit.json),
      cacheHit: true,
      fetchedAt: hit.fetchedAt,
      raw: hit.json,
      metrics,
    });
    return;
  }

  const bridge = await fetchBridge(
    key,
    uid ? { platform, uid } : { platform, player: player! },
  );

  const err = readApiError(bridge.json);
  const fetchedAt = new Date().toISOString();
  if (bridge.ok && !err) {
    bridgeCache.set(ck, { json: bridge.json, fetchedAt });
  }

  res.status(bridge.ok && !err ? 200 : bridge.status >= 400 ? bridge.status : 502).json({
    ok: bridge.ok && !err,
    cacheHit: false,
    fetchedAt,
    httpStatus: bridge.status,
    error: err ?? (bridge.ok ? undefined : `HTTP ${bridge.status}`),
    raw: bridge.json,
    metrics: extractMetricsFromBridge(bridge.json),
  });
});

app.get("/api/matches/:friendId", async (req, res) => {
  let key: string;
  try {
    key = apiKey();
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
    return;
  }

  const friendId = req.params.friendId;
  const friends = loadFriends(projectRoot);
  const f = friends.find((x) => x.id === friendId);
  if (!f) {
    res.status(404).json({ error: "Unknown friend id" });
    return;
  }
  if (!f.uid) {
    res.status(400).json({ error: "Friend has no uid — add uid to friends.json" });
    return;
  }

  const limitRaw = typeof req.query.limit === "string" ? Number(req.query.limit) : 30;
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0 && limitRaw <= 200 ? Math.floor(limitRaw) : 30;
  const mode = typeof req.query.mode === "string" ? req.query.mode : undefined;

  const gk = `games:${f.uid}:${limit}:${mode ?? "all"}`;
  const hit = gamesCache.get(gk);
  if (hit) {
    res.json({
      ok: !readApiError(hit.json),
      friendId: f.id,
      uid: f.uid,
      platform: f.platform,
      fetchedAt: hit.fetchedAt,
      cacheHit: true,
      matches: scoreGamesResponse(hit.json),
    });
    return;
  }

  const games = await fetchGames(key, f.uid, { limit, mode });
  const err = readApiError(games.json);
  const fetchedAt = new Date().toISOString();
  if (games.ok && !err) {
    gamesCache.set(gk, { json: games.json, fetchedAt });
  }

  res.status(games.ok && !err ? 200 : games.status >= 400 ? games.status : 502).json({
    ok: games.ok && !err,
    error: err ?? (games.ok ? undefined : `HTTP ${games.status}`),
    httpStatus: games.status,
    friendId: f.id,
    uid: f.uid,
    platform: f.platform,
    fetchedAt,
    cacheHit: false,
    matches: scoreGamesResponse(games.json),
  });
});

app.get("/api/squad-history", async (req, res) => {
  let key: string;
  try {
    key = apiKey();
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
    return;
  }

  const limitRaw = typeof req.query.limit === "string" ? Number(req.query.limit) : 30;
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0 && limitRaw <= 200 ? Math.floor(limitRaw) : 30;
  const mode = typeof req.query.mode === "string" ? req.query.mode : undefined;

  const allFriends = loadFriends(projectRoot);
  const friendIds = allFriends.map((f) => f.id);
  const rosterMeta = allFriends.map((f) => ({
    id: f.id,
    displayName: f.displayName,
    platform: f.platform,
    hasUid: Boolean(f.uid),
  }));

  const delay = staggerMs();
  const fetchErrors: Record<string, string> = {};
  const tags: ReturnType<typeof tagGamesForFriend> = [];

  let uidFetchIndex = 0;
  for (const f of allFriends) {
    if (!f.uid) continue;
    if (uidFetchIndex > 0) await sleep(delay);
    uidFetchIndex++;

    const gk = `games:${f.uid}:${limit}:${mode ?? "all"}`;
    const hit = gamesCache.get(gk);

    if (hit) {
      const err = readApiError(hit.json);
      if (err) {
        fetchErrors[f.id] = err;
        continue;
      }
      tags.push(...tagGamesForFriend(f.id, f.displayName, f.platform, hit.json));
      continue;
    }

    const gamesRes = await fetchGames(key, f.uid, { limit, mode });
    const err = readApiError(gamesRes.json);
    if (!gamesRes.ok || err) {
      fetchErrors[f.id] = err ?? `HTTP ${gamesRes.status}`;
      continue;
    }
    const fetchedAt = new Date().toISOString();
    gamesCache.set(gk, { json: gamesRes.json, fetchedAt });
    tags.push(...tagGamesForFriend(f.id, f.displayName, f.platform, gamesRes.json));
  }

  const games = buildSquadHistoryGames(friendIds, tags);

  res.json({
    ok: Object.keys(fetchErrors).length === 0,
    fetchErrors: Object.keys(fetchErrors).length ? fetchErrors : undefined,
    friends: rosterMeta,
    games,
    updatedAt: new Date().toISOString(),
  });
});

const port = Number(process.env.PORT) || 3001;

if (process.env.NODE_ENV === "production") {
  const dist = join(projectRoot, "dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => {
    res.sendFile(join(dist, "index.html"));
  });
}

app.listen(port, () => {
  console.error(`[server] http://localhost:${port}`);
});
