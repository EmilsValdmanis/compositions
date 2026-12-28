# Game statistics

The [game engine](../game/src) updates counters on successful moves. Each room saves its current game and a revision in Postgres. The [room store](../../apps/server/src/rooms.ts) checks that revision before publishing a change. Stay on one API replica because it also owns the live WebSocket connections.

## Checkpoints

The first deal creates an `in_progress` row in `games`. A new deal, completed round or forfeit updates the game and its cumulative `game_results` rows. A player's `statistics` JSONB object uses the same fields as the [engine schema](../game/src/state.ts). Every accepted move persists the recoverable state in `rooms`.

When a game ends, one transaction stores its results, updates the lobby for the next game and, where applicable, updates lifetime totals and Elo. A retry can only update a game while it is `in_progress`. A failed write leaves the previous room in memory. Players can resubmit the action.

- `completed` and `forfeit` contribute to history and lifetime totals. Full games contribute to Elo and leaderboards. Quick games have their own unranked totals.
- `mutual_end`, `technical_abort` and `abandoned` retain the latest per-game statistics with null placements. They count in the admin lifecycle view.
- Active playtime runs while all remaining players are connected. Each gap contributes at most 15 minutes. Restored rooms start offline, so downtime is excluded.
- Analytics group games by start date in Europe/Riga and reports by creation and resolution dates. Healthy finish rate divides normal completions by all terminal games.

## Aggregation

`player_statistics` contains one row per user and game mode. The [career aggregator](src/career.ts) adds counts, playtime and placement. It merges maxima, the lowest nonzero opening turn and winning streaks at game boundaries. The [statistics writer](src/statistics.ts) saves those results. New counters belong in the engine schema and the successful transition that owns them. Add an explicit aggregation rule if a counter is not additive.

For example, the following query returns joker reclaims per round after at least 10 ranked games and 25 rounds.

```sql
SELECT user_id,
       (totals->>'jokersReclaimed')::numeric / NULLIF((totals->>'roundsPlayed')::int, 0) AS reclaim_rate
FROM player_statistics
WHERE game_mode = 'full'
  AND (totals->>'gamesPlayed')::int >= 10
  AND (totals->>'roundsPlayed')::int >= 25;
```

## Elo and rankings

[Rating rules](src/rating.ts) start players at 1,000 with K = 32 and a scale of 400. Each pair uses pre-game ratings and awards 1 for a better placement, 0 for a worse one or 0.5 for a tie. Average the change across opponents, round halves away from zero and floor the result at zero. Players in an equal-rated duel gain and lose 16 points.

Career rows are locked in UUID order. `game_rating_changes` stores the before and after values with the rule version. Increment that version when changing the calculation. Existing results keep their original version. Tier changes only affect presentation.

| Tier | Minimum Elo |
| --- | ---: |
| Bronze | 0 |
| Silver | 1,200 |
| Gold | 1,400 |
| Platinum | 1,600 |
| Diamond | 1,800 |
| Master | 2,000 |
| Grand Master | 2,200 |

Leaderboard pages and the viewer's placement use one SQL snapshot. The sort order is descending score then ascending UUID. Each cursor includes the metric, scope and a fingerprint of eligible users and scores. A changed fingerprint restarts pagination with `reset` set to true.
