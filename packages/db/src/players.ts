import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import {
  playerGameHistorySchema,
  playerProfileSchema,
  type GameHistoryFilter,
} from "@compositions/protocol/http";
import type { Database } from "./client";
import { careers, games, results, user } from "./schema";
import { emptyCareer } from "./statistics";

export interface Page {
  page: number;
  pageSize: number;
}
export function pageInfo({ page, pageSize }: Page, totalItems: number) {
  return { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) };
}

export async function playerProfile(db: Database, id: string) {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      mode: careers.gameMode,
      totals: careers.totals,
    })
    .from(user)
    .leftJoin(careers, eq(user.id, careers.userId))
    .where(and(eq(user.id, id), eq(user.isAnonymous, false)));
  const profile = rows[0];
  if (!profile) return null;
  // Strip private and unused fields before returning the public profile.
  return playerProfileSchema.parse({
    id: profile.id,
    name: profile.name,
    imageUrl: profile.image ?? "",
    rankedFull: rows.find((r) => r.mode === "full")?.totals ?? emptyCareer(),
    quick: rows.find((r) => r.mode === "quick")?.totals ?? emptyCareer(),
  });
}

export async function gameHistory(db: Database, id: string, mode: GameHistoryFilter, page: Page) {
  const filter = and(
    inArray(games.status, ["completed", "forfeit"]),
    mode === "all" ? undefined : eq(games.gameMode, mode),
  );
  const [total, rows] = await Promise.all([
    db
      .select({ items: count(games.id) })
      .from(user)
      .leftJoin(results, eq(user.id, results.userId))
      .leftJoin(games, and(eq(results.gameId, games.id), filter))
      .where(and(eq(user.id, id), eq(user.isAnonymous, false)))
      .groupBy(user.id),
    db
      .select({
        id: games.id,
        status: games.status,
        gameMode: games.gameMode,
        completedAt: games.completedAt,
        playerCount: games.playerCount,
        placement: results.placement,
        forfeited: results.forfeited,
        totalPoints: results.totalPoints,
        roundsPlayed: sql<number>`(${results.statistics}->>'roundsPlayed')::integer`,
        roundsWon: sql<number>`(${results.statistics}->>'roundsWon')::integer`,
        playtimeSeconds: games.playtimeSeconds,
      })
      .from(results)
      .innerJoin(games, eq(results.gameId, games.id))
      .where(and(eq(results.userId, id), filter))
      .orderBy(desc(games.completedAt), desc(games.id))
      .limit(page.pageSize)
      .offset((page.page - 1) * page.pageSize),
  ]);
  if (!total[0]) return null;
  return playerGameHistorySchema.parse({
    ...pageInfo(page, total[0].items),
    games: rows.map((g) => ({
      ...g,
      won: g.placement === 1,
      ranked: g.gameMode === "full",
      completedAt: g.completedAt?.toISOString(),
    })),
  });
}
