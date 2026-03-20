import type { MatchesResponse } from "@shared/matchPerformance.ts";
import type { SquadHistoryResponse } from "@shared/squadHistory.ts";
import type { RosterResponse } from "@shared/types.ts";

export async function fetchRoster(): Promise<RosterResponse> {
  const res = await fetch("/api/roster");
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error("Roster response was not JSON");
  }
  if (!res.ok) {
    const msg =
      body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Roster failed (${res.status})`;
    throw new Error(msg);
  }
  return body as RosterResponse;
}

export async function fetchMatches(
  friendId: string,
  opts?: { limit?: number; mode?: string },
): Promise<MatchesResponse> {
  const q = new URLSearchParams();
  if (opts?.limit != null) q.set("limit", String(opts.limit));
  if (opts?.mode) q.set("mode", opts.mode);
  const qs = q.toString();
  const res = await fetch(`/api/matches/${encodeURIComponent(friendId)}${qs ? `?${qs}` : ""}`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error("Matches response was not JSON");
  }
  return body as MatchesResponse;
}

export async function fetchSquadHistory(opts?: { limit?: number; mode?: string }): Promise<SquadHistoryResponse> {
  const q = new URLSearchParams();
  if (opts?.limit != null) q.set("limit", String(opts.limit));
  if (opts?.mode) q.set("mode", opts.mode);
  const qs = q.toString();
  const res = await fetch(`/api/squad-history${qs ? `?${qs}` : ""}`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error("Squad history response was not JSON");
  }
  if (!res.ok) {
    const msg =
      body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Squad history failed (${res.status})`;
    throw new Error(msg);
  }
  return body as SquadHistoryResponse;
}
