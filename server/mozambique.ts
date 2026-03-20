const BASE = "https://api.mozambiquehe.re";

export type BridgeParams =
  | { platform: string; uid: string; player?: undefined }
  | { platform: string; player: string; uid?: undefined };

export async function fetchBridge(apiKey: string, params: BridgeParams): Promise<{
  ok: boolean;
  status: number;
  json: unknown;
}> {
  const url = new URL(`${BASE}/bridge`);
  url.searchParams.set("platform", params.platform);
  url.searchParams.set("auth", apiKey);
  if ("uid" in params && params.uid) {
    url.searchParams.set("uid", params.uid);
  } else if ("player" in params && params.player) {
    url.searchParams.set("player", params.player);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: apiKey,
    },
  });

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    json = { Error: "Invalid JSON from upstream", httpStatus: res.status };
  }

  return { ok: res.ok, status: res.status, json };
}

export function readApiError(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const err = (json as Record<string, unknown>)["Error"];
  return typeof err === "string" ? err : null;
}

export async function fetchGames(
  apiKey: string,
  uid: string,
  opts: { limit?: number; mode?: string; start?: number; end?: number } = {},
): Promise<{ ok: boolean; status: number; json: unknown }> {
  const url = new URL(`${BASE}/games`);
  url.searchParams.set("auth", apiKey);
  url.searchParams.set("uid", uid);
  if (opts.limit != null) url.searchParams.set("limit", String(opts.limit));
  if (opts.mode) url.searchParams.set("mode", opts.mode);
  if (opts.start != null) url.searchParams.set("start", String(opts.start));
  if (opts.end != null) url.searchParams.set("end", String(opts.end));

  const res = await fetch(url.toString(), {
    headers: { Authorization: apiKey },
  });

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    json = { Error: "Invalid JSON from upstream", httpStatus: res.status };
  }

  return { ok: res.ok, status: res.status, json };
}
