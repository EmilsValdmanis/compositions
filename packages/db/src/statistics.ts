import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { gameOver, placement, type State } from "@compositions/game";
import type { GameConclusionSnapshot } from "@compositions/protocol";
import type { Transaction } from "./client";
import { ratings, ratingRules } from "./rating";
import { careers, games, ratingChanges, results, type Status } from "./schema";
import { emptyCareer, accumulate } from "./career";

export interface Checkpoint {
  id: string;
  roomCode: string;
  startedAt: number;
  playtimeMs: number;
  game: State;
  players: readonly { playerId: string; userId: string }[];
  conclusion?: GameConclusionSnapshot;
}

// Persist with the room in the same transaction. Only the first transition
// out of in_progress may update career totals and ratings.
export async function saveGame(tx: Transaction, checkpoint: Checkpoint, now: number) {
  const { id, roomCode, game, players, startedAt, playtimeMs, conclusion } = checkpoint;
  const { gameMode } = game;
  const status: Status =
    game.phase !== gameOver
      ? "in_progress"
      : (conclusion?.kind ?? (game.roundWinnerIndex < 0 ? "abandoned" : "completed"));
  const scored = status === "completed" || status === "forfeit";
  const progress = {
    status,
    roundsPlayed: game.round,
    completedAt: status === "in_progress" ? null : new Date(now),
    playtimeSeconds: Math.floor(playtimeMs / 1000),
  };
  const [saved] = await tx
    .insert(games)
    .values({
      id,
      roomCode,
      gameMode,
      playerCount: game.players.length,
      startedAt: new Date(startedAt),
      ...progress,
    })
    .onConflictDoUpdate({
      target: games.id,
      set: {
        ...progress,
        playtimeSeconds: sql`greatest(${games.playtimeSeconds},excluded.playtime_seconds)`,
      },
      setWhere: eq(games.status, "in_progress"),
    })
    .returning({ seconds: games.playtimeSeconds });
  if (!saved) return;

  const ordered = game.players
    .map((p) => {
      const seat = players.find((s) => s.playerId === p.id);
      if (!seat) throw new Error("Missing game participant");
      return {
        userId: seat.userId,
        statistics: p.statistics,
        placement: placement(game, p),
        forfeited: p.forfeited,
        totalPoints: p.totalPoints,
      };
    })
    .sort((a, b) => (a.userId < b.userId ? -1 : 1));
  await tx
    .insert(results)
    .values(ordered.map((p) => ({ ...p, gameId: id, placement: scored ? p.placement : null })))
    .onConflictDoUpdate({
      target: [results.gameId, results.userId],
      set: {
        placement: sql`excluded.placement`,
        statistics: sql`excluded.statistics`,
        forfeited: sql`excluded.forfeited`,
        totalPoints: sql`excluded.total_points`,
      },
    });
  if (!scored) return;
  if (ordered.filter((p) => p.placement === 1 && !p.forfeited).length !== 1)
    throw new Error("Invalid game winner");

  // Always acquire row locks in UUID order, including for quick games.
  const empty = emptyCareer();
  await tx
    .insert(careers)
    .values(ordered.map(({ userId }) => ({ userId, gameMode, totals: empty })))
    .onConflictDoNothing();
  const previous = await tx
    .select()
    .from(careers)
    .where(
      and(
        eq(careers.gameMode, gameMode),
        inArray(
          careers.userId,
          ordered.map((p) => p.userId),
        ),
      ),
    )
    .orderBy(asc(careers.userId))
    .for("update");
  const after =
    gameMode === "full"
      ? ratings(ordered.map((p, i) => ({ rating: previous[i]!.rating, placement: p.placement })))
      : null;
  if (after)
    await tx.insert(ratingChanges).values(
      ordered.map(({ userId }, i) => ({
        gameId: id,
        userId,
        ratingBefore: previous[i]!.rating,
        ratingAfter: after[i]!,
        rulesVersion: ratingRules.version,
      })),
    );
  await tx
    .insert(careers)
    .values(
      ordered.map((p, i) => ({
        userId: p.userId,
        gameMode,
        totals: accumulate(previous[i]!.totals, p, saved.seconds),
        rating: after?.[i] ?? previous[i]!.rating,
      })),
    )
    .onConflictDoUpdate({
      target: [careers.userId, careers.gameMode],
      set: { totals: sql`excluded.totals`, rating: sql`excluded.rating` },
    });
}
