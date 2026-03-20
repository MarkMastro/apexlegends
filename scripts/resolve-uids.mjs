#!/usr/bin/env node
/**
 * Resolves PSN/Xbox/PC names to UIDs via Mozambique nametouid and writes friends.json.
 * Requires MOZAMBIQUE_API_KEY (or API_KEY / api_key) in .env and a verified portal account.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

await import("dotenv/config");

const key =
  process.env.MOZAMBIQUE_API_KEY?.trim() ||
  process.env.API_KEY?.trim() ||
  process.env.api_key?.trim();

if (!key) {
  console.error("Set MOZAMBIQUE_API_KEY in .env");
  process.exit(1);
}

const stagger = Number(process.env.ROSTER_STAGGER_MS ?? 2100);

const path = join(root, "friends.json");
const friends = JSON.parse(readFileSync(path, "utf-8"));

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

for (let i = 0; i < friends.length; i++) {
  const f = friends[i];
  if (f.uid) {
    console.error(`skip ${f.id} (already has uid)`);
    continue;
  }
  if (!f.player) {
    console.error(`skip ${f.id} (no player name)`);
    continue;
  }
  if (i > 0) await sleep(Number.isFinite(stagger) && stagger > 0 ? stagger : 2100);

  const url = new URL("https://api.mozambiquehe.re/nametouid");
  url.searchParams.set("auth", key);
  url.searchParams.set("player", f.player);
  url.searchParams.set("platform", f.platform);

  const res = await fetch(url, { headers: { Authorization: key } });
  const json = await res.json();

  if (json?.Error) {
    console.error(`${f.id}: ${json.Error}`);
    continue;
  }

  const uid = json?.uid ?? json?.UID ?? json?.result?.uid;
  if (typeof uid !== "string" || !uid.length) {
    console.error(`${f.id}: unexpected response`, JSON.stringify(json));
    continue;
  }

  f.uid = uid;
  console.error(`${f.id}: uid ${uid}`);
}

writeFileSync(path, JSON.stringify(friends, null, 2) + "\n", "utf-8");
console.error("Wrote friends.json");
