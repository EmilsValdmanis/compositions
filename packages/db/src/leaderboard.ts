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
  const members =
    scope === "global"
      ? sql.empty()
      : sql`and (p.user_id=${viewer} or exists(
    select 1 from ${friendships} f where f.accepted and (
      (f.sender_id=${viewer} and f.recipient_id=p.user_id) or (f.recipient_id=${viewer} and f.sender_id=p.user_id)
    )
  ))`;
  // Rank, page and fingerprint must come from the same SQL snapshot. A
  // changed score or membership restarts pagination even across tied ranks.
  const reset = cursor ? sql`revision <> ${cursor.revision}` : sql`false`;
  const after = cursor
    ? sql`where ${reset} or score < ${cursor.score} or (score=${cursor.score} and "playerId" > ${cursor.playerId})`
    : sql.empty();
  const [row] = await db.execute(sql`
    with ranked as (
      select row_number() over(order by ${score} desc, p.user_id) as rank, ${score} as score,
        u.id as "playerId", u.name, coalesce(u.image,'') as "imageUrl",
        ${metrics.wins} as wins, ${metrics.games} as "gamesPlayed", ${metrics.rounds} as "roundsWon",
        ${metrics.points} as "pointsInflicted", ${metrics.playtime} as "totalPlaytimeSeconds"
      from ${careers} p join ${user} u on u.id=p.user_id where p.game_mode='full' ${members}
    ), version as (
      select md5(coalesce(string_agg("playerId"::text || ':' || score::text, ',' order by "playerId"),'')) as revision from ranked
    ), page as (
      select ranked.* from ranked cross join version ${after}
      order by score desc,"playerId" limit ${limit + 1}
    )
    select revision,${reset} as reset,coalesce((select jsonb_agg(page order by rank) from page),'[]') as players,
      (select to_jsonb(ranked) from ranked where "playerId"=${viewer}) as placement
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
