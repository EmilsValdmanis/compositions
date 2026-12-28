import { handPoints, keyedCards } from "@compositions/game";
import { SeatPortrait } from "#/game/players/seat-portrait";
import type { WinningHand } from "./special-win";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import Sent02Icon from "@hugeicons/core-free-icons/Sent02Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { GameSnapshot } from "@compositions/protocol";
import { resultScoreState, type RankingRow } from "./results-state";
import { GameCard } from "#/game/cards/game-card";
import { Avatar, AvatarFallback } from "#/components/ui/avatar";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "#/components/ui/popover";
import { Caption, P } from "#/components/typography";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import {
  type ResultScoreTimelinePhase,
  SCORE_COUNT_DURATION_MS,
  SCORE_ADJUSTMENT_COUNT_DURATION_MS,
  type ScoreRevealState,
} from "./use-score-reveal";
import { WinnerCrown } from "./winner";

function GradualScoreNumber({
  from,
  value,
  isCounting,
  prefix,
  duration = SCORE_COUNT_DURATION_MS,
  trend = 1,
}: {
  from: number;
  value: number;
  isCounting: boolean;
  prefix?: string;
  duration?: number;
  trend?: 1 | -1;
}) {
  const shouldReduceMotion = useShouldReduceMotion();
  const [displayedValue, setDisplayedValue] = useState(isCounting ? from : value);

  useEffect(() => {
    if (!isCounting || shouldReduceMotion || from === value) return;

    // NumberFlow interpolates between targets at the display refresh rate.
    // Avoid restarting its animations once per point for three-digit scores.
    const steps = Math.min(Math.abs(value - from), Math.ceil(duration / 40));
    let step = 0;
    const timer = window.setInterval(() => {
      step++;
      setDisplayedValue(Math.round(from + (value - from) * (step / steps)));
      if (step >= steps) window.clearInterval(timer);
    }, duration / steps);

    return () => window.clearInterval(timer);
  }, [duration, from, isCounting, shouldReduceMotion, value]);

  return (
    <AnimatedNumber
      value={isCounting && !shouldReduceMotion ? displayedValue : value}
      prefix={prefix}
      trend={trend}
    />
  );
}

function ResultPoints({
  playerState,
  phase,
}: {
  playerState: GameSnapshot["players"][number];
  phase: ResultScoreTimelinePhase;
}) {
  const isCountingUp = phase === "counting";
  const isCountingDown = phase === "adjusting";
  const score = resultScoreState(
    playerState,
    isCountingUp ? "round" : isCountingDown ? "adjusted" : phase,
  );
  const previousScore = resultScoreState(playerState, "previous");
  const roundScore = resultScoreState(playerState, "round");
  const showFlyingIndicator = phase === "adjusted" && score.isOverHundred;

  return (
    <>
      <TableCell
        className="relative text-right"
        data-score-phase={phase}
        data-flying={score.isOverHundred || undefined}
      >
        <div className="flex min-h-9 items-center justify-end">
          <P
            size="sm"
            data-score-value-slot
            data-flying-value={score.isShowingAdjustment || undefined}
            className={cn(
              "relative inline-block w-[3ch] text-right font-medium tabular-nums transition-colors duration-200",
              score.isShowingOverHundred && "text-destructive",
              score.isShowingAdjustment && "text-primary",
            )}
            title={
              score.isShowingAdjustment
                ? m.flying_score_adjustment({
                    from: score.unadjustedTotal,
                    to: playerState.totalPoints,
                  })
                : undefined
            }
          >
            <span
              data-score-total
              className="relative inline-block text-score @max-lg:text-score-sm"
            >
              {showFlyingIndicator ? (
                <span
                  className="absolute top-1/2 right-[calc(100%+0.25rem)] -translate-y-1/2"
                  aria-hidden="true"
                >
                  <span
                    data-flying-icon
                    className="flying-score-plane block size-4 text-primary @max-[22rem]:w-3"
                  >
                    <HugeiconsIcon icon={Sent02Icon} className="size-full" strokeWidth={2} />
                  </span>
                </span>
              ) : null}
              <GradualScoreNumber
                key={`total-${phase}`}
                from={isCountingDown ? roundScore.displayedTotal : previousScore.displayedTotal}
                value={score.displayedTotal}
                isCounting={isCountingUp || isCountingDown}
                duration={isCountingDown ? SCORE_ADJUSTMENT_COUNT_DURATION_MS : undefined}
                trend={isCountingDown ? -1 : 1}
              />
            </span>
          </P>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Caption
          data-round-value-slot
          className={cn(
            "inline-block w-[4ch] text-right",
            score.displayedGained > 0 && "font-medium text-primary",
          )}
        >
          <span data-score-gained>
            <GradualScoreNumber
              key={`gained-${phase}`}
              from={previousScore.displayedGained}
              value={score.displayedGained}
              isCounting={isCountingUp}
              prefix={score.displayedGained > 0 ? "+" : undefined}
            />
          </span>
        </Caption>
      </TableCell>
    </>
  );
}

function ResultHandPopover({
  special,
  hand,
  playerName,
}: {
  special: WinningHand | null;
  hand: GameSnapshot["hand"];
  playerName: string;
}) {
  const title = special
    ? m.winning_hand({ name: playerName })
    : m.leftover_hand({ name: playerName });
  return (
    <Popover openOnHover delay={180}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="ml-auto w-fit"
            aria-label={title}
          />
        }
      >
        <P size="sm" className="font-medium tabular-nums">
          <AnimatedNumber value={hand.length} className="translate-y-[0.1em]" />
        </P>
        <HugeiconsIcon icon={Cards02Icon} data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent
        container={globalThis.document?.body}
        animation="fade"
        side="top"
        className="w-[min(22rem,calc(100vw-2rem))] text-left whitespace-normal"
      >
        <div className="flex items-center justify-between gap-2">
          <PopoverTitle className="wrap-anywhere">{title}</PopoverTitle>
          {!special ? (
            <Badge variant="secondary" className="shrink-0">
              {hand.length === 1 && hand[0]?.rank === 1
                ? m.lone_ace()
                : m.hand_total({ points: handPoints(hand) })}
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 pb-1">
          {special
            ? special.groups.map((group, index) => (
                <div className="flex -space-x-4" key={index}>
                  {group.map((card, i) => (
                    <GameCard key={i} card={card} size="compact" />
                  ))}
                </div>
              ))
            : keyedCards(hand).map(({ card, key }) => (
                <GameCard key={key} card={card} size="compact" />
              ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ResultsScoreTable({
  special,
  rows,
  sessionWins,
  revealState,
  scorePlayerIds,
  shouldReduceMotion,
}: {
  special: WinningHand | null;
  rows: RankingRow[];
  sessionWins?: Record<string, number>;
  revealState: ScoreRevealState;
  scorePlayerIds: Set<string>;
  shouldReduceMotion: boolean;
}) {
  return (
    <Table variant="scores">
      <TableHeader>
        <TableRow>
          <TableHead className={cn("w-[8%] @max-lg:w-[7%]", sessionWins && "@max-lg:hidden")}>
            #
          </TableHead>
          <TableHead>{m.player()}</TableHead>
          <TableHead className="w-[17%] text-right">{m.cards()}</TableHead>
          <TableHead className="w-[17%] text-right @max-lg:w-[19%]">{m.score()}</TableHead>
          <TableHead className="w-[17%] text-right @max-lg:w-[19%]">{m.round()}</TableHead>
          {sessionWins && (
            <TableHead className="w-[17%] text-right @max-lg:w-[21%]">{m.wins()}</TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ rank, player, playerState, isRoundWinner }) => {
          const playerName = player?.name ?? m.unknown_player();
          const scorePhase = shouldReduceMotion
            ? "adjusted"
            : scorePlayerIds.has(playerState.playerId)
              ? (revealState.phaseByPlayerId[playerState.playerId] ?? "previous")
              : "adjusted";

          return (
            <motion.tr
              key={playerState.playerId}
              layout="position"
              data-slot="result-row"
              data-player-id={playerState.playerId}
              data-rankings-reordered={revealState.hasReordered || undefined}
              className={cn(
                "border-b transition-colors last:border-0 hover:bg-muted/50",
                isRoundWinner && "border-primary/35 bg-primary/10 hover:bg-primary/15",
              )}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
            >
              <TableCell className={sessionWins ? "@max-lg:hidden" : undefined}>
                <P size="sm" className={cn("font-medium", isRoundWinner && "text-primary")}>
                  {rank}
                </P>
              </TableCell>
              <TableCell>
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar
                    size="sm"
                    className={sessionWins ? "@max-lg:hidden" : "@max-[22rem]:hidden"}
                    aria-label={
                      isRoundWinner ? m.winner_accessible({ name: playerName }) : playerName
                    }
                  >
                    {player ? (
                      <SeatPortrait player={player} />
                    ) : (
                      <AvatarFallback>
                        <HugeiconsIcon icon={UserIcon} strokeWidth={2} />
                      </AvatarFallback>
                    )}
                    {isRoundWinner ? <WinnerCrown /> : null}
                  </Avatar>
                  <P
                    size="sm"
                    title={playerName}
                    className={cn("truncate font-bold", isRoundWinner && "text-primary")}
                  >
                    {playerName}
                  </P>
                </div>
              </TableCell>
              <TableCell className="text-right">
                {playerState.hand && playerState.hand.length !== 0 ? (
                  <ResultHandPopover
                    special={isRoundWinner ? special : null}
                    hand={playerState.hand}
                    playerName={playerName}
                  />
                ) : null}
              </TableCell>
              <ResultPoints playerState={playerState} phase={scorePhase} />
              {sessionWins && (
                <TableCell className="text-right">
                  {sessionWins[playerState.playerId] ?? 0}
                </TableCell>
              )}
            </motion.tr>
          );
        })}
      </TableBody>
    </Table>
  );
}
