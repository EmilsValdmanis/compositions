import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
  leaderboardMetricSchema,
  leaderboardScopeSchema,
  leaderboardPlayerSchema,
  type LeaderboardMetric,
  type LeaderboardScope,
  type LeaderboardPage,
  type LeaderboardPlayer,
} from "@compositions/protocol/http";
import type { Database } from "./client";
import { tier } from "./rating";
import { careers, user, friendships } from "./schema";

const cursorSchema = z.strictObject({
  metric: leaderboardMetricSchema,
  scope: leaderboardScopeSchema,
  score: z.int().nonnegative(),
  playerId: z.uuid(),
  revision: z.string().length(32),
});
type Cursor = z.infer<typeof cursorSchema>;

export function parseCursor(raw: string, metric: LeaderboardMetric, scope: LeaderboardScope) {
  if (raw.length > 512 || !/^[a-zA-Z\d_-]+$/.test(raw)) return null;
  try {
    const data = cursorSchema.parse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    return data.metric === metric && data.scope === scope ? data : null;
  } catch {
    return null;
  }
}

const metrics = {
  elo: sql`p.rating`,
  wins: sql`(p.totals->>'gamesWon')::bigint`,
  games: sql`(p.totals->>'gamesPlayed')::bigint`,
  playtime: sql`(p.totals->>'totalPlaytimeSeconds')::bigint`,
  rounds: sql`(p.totals->>'roundsWon')::bigint`,
  points: sql`(p.totals->>'pointsInflicted')::bigint`,
} satisfies Record<LeaderboardMetric, SQL>;

const pageRow = z.object({
  revision: z.string(),
  reset: z.boolean(),
  players: leaderboardPlayerSchema.array(),
  placement: leaderboardPlayerSchema.nullable(),
});

export async function leaderboard(
  db: Database,
  viewer: string,
  metric: LeaderboardMetric,
  scope: LeaderboardScope,
  limit: number,
  cursor?: Cursor,
): Promise<LeaderboardPage> {
  const score = metrics[metric];
  // The friendship pair is unique in either direction and cannot be self.
  // Limit candidates before ranking instead of probing for every player.
  const members =
    scope === "global"
      ? sql.empty()
      : sql`
      inner join (
        select ${viewer}::uuid as user_id
        union all
        select case when sender_id=${viewer} then recipient_id else sender_id end
        from ${friendships}
        where accepted and (sender_id=${viewer} or recipient_id=${viewer})
      ) friends on friends.user_id=p.user_id`;
  // Rank, page and fingerprint must come from the same SQL snapshot. A
  // changed score or membership restarts pagination even across tied ranks.
  const reset = cursor ? sql`revision <> ${cursor.revision}` : sql`false`;
  const after = cursor
    ? sql`where ${reset} or score < ${cursor.score} or (score=${cursor.score} and "playerId" > ${cursor.playerId})`
    : sql.empty();
  const [row] = await db.execute(sql`
    with ranked as (
      select p.user_id as "playerId", ${score} as score,
        row_number() over(order by ${score} desc, p.user_id) as rank
      from ${careers} p ${members} where p.game_mode='full'
    ), version as (
      -- A fixed-size change token for pagination. Aggregate typed pairs
      -- without sorting or concatenating every row on the leaderboard.
      select md5(concat(count(*), ':',
        bit_xor(hash_record_extended(row("playerId", score), 0)), ':',
        bit_xor(hash_record_extended(row("playerId", score), 1)))) as revision
      from ranked
    ), page as (
      select ranked.* from ranked cross join version ${after}
      order by rank limit ${limit + 1}
    ), visible as (
      select * from page union select * from ranked where "playerId"=${viewer}
    ), details as (
      select v.*, u.name, coalesce(u.image,'') as "imageUrl",
        ${metrics.wins} as wins, ${metrics.games} as "gamesPlayed", ${metrics.rounds} as "roundsWon",
        ${metrics.points} as "pointsInflicted", ${metrics.playtime} as "totalPlaytimeSeconds"
      from visible v join ${user} u on u.id=v."playerId"
      join ${careers} p on p.user_id=u.id and p.game_mode='full'
    )
    select revision, ${reset} as reset, coalesce(
      (select jsonb_agg(d order by d.rank) from details d join page using ("playerId")), '[]'
    ) as players, (select to_jsonb(d) from details d where "playerId"=${viewer}) as placement
    from version
  `);
  const result = pageRow.parse(row);
  const players = result.players.slice(0, limit);
  const last = players.at(-1);
  const next =
    last && result.players.length > limit
      ? { metric, scope, score: last.score, playerId: last.playerId, revision: result.revision }
      : null;
  const ranked = (p: LeaderboardPlayer) => (metric === "elo" ? { ...p, tier: tier(p.score) } : p);
  return {
    metric,
    scope,
    reset: result.reset,
    players: players.map(ranked),
    placement: result.placement && ranked(result.placement),
    nextCursor: next ? Buffer.from(JSON.stringify(next)).toString("base64url") : null,
  };
}
