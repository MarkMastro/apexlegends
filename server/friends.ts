import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const friendSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  platform: z.enum(["PC", "PS4", "X1", "SWITCH"]),
  player: z.string().optional(),
  uid: z.string().min(1).optional(),
});

const rosterSchema = z.array(friendSchema);

export type FriendRow = z.infer<typeof friendSchema>;

export function loadFriends(cwd = process.cwd()): FriendRow[] {
  const path = join(cwd, "friends.json");
  const raw = readFileSync(path, "utf-8");
  return rosterSchema.parse(JSON.parse(raw));
}

export function assertFriendQueryable(f: FriendRow): void {
  if (!f.uid && !f.player) {
    throw new Error(`Friend ${f.id} needs either uid or player`);
  }
}
