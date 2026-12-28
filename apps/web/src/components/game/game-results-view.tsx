import { useIsMobile } from "#/hooks/use-mobile";
import { DealSummary } from "#/components/game/deal-summary";
import { ReadyButton } from "./ready-button";
import { handPoints } from "@compositions/game";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import { Coast } from "#/components/coast";
import { SeatPortrait } from "#/components/game/game-view-utils";
import { SpecialWinCards, winningHand, type WinningHand } from "./special-win";
import { keyedCards } from "#/components/game/card";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Cards02Icon from "@hugeicons/core-free-icons/Cards02Icon";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import Sent02Icon from "@hugeicons/core-free-icons/Sent02Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { type CompletedGameSnapshot } from "#/lib/game-lobby-state";
import {
  type DealingChoiceRequest,
  type GameSnapshot,
  type PlayerSnapshot,
  type SocialState,
} from "@compositions/protocol";
import { DealChoicePanel, type DealChoiceState } from "#/components/game/deal-choice-panel";
import { resultScoreState, type ResultScorePhase } from "#/components/game/game-results-state";
import { GameBoardPlayers } from "#/components/game/game-board-players";
import { GameCard } from "#/components/game/game-card";
import { Avatar, AvatarFallback } from "#/components/ui/avatar";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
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
import { fireCelebrationConfetti, fireStreamingCelebrationConfetti } from "#/lib/confetti";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type GameResultsViewProps = {
  room: CompletedGameSnapshot["room"] | null;
  game: GameSnapshot;
  players: PlayerSnapshot[];
  playerId: string;
  dealChoice: DealChoiceState;
  onNextRoundReady?: (gameId: string, round: number, ready: boolean) => Promise<unknown>;
  connected?: boolean;
  rematchReadyPlayerIds?: string[];
  rematchAction?: ReactNode;
  onBackToLobby?: () => void;
  onChooseDealing: (choice: DealingChoiceRequest) => void;
  onSendEmote: (emoji: string) => void;
  social?: SocialState;
  onSendFriendRequest?: (userId: string) => Promise<unknown>;
};

type ResultScoreTimelinePhase = ResultScorePhase | "counting" | "adjusting";

const SCORE_REVEAL_DELAY_MS = 700;
const SCORE_REVEAL_STEP_MS = 1_000;
const SCORE_COUNT_DURATION_MS = 620;
const SCORE_ADJUSTMENT_HOLD_MS = 180;
const SCORE_ADJUSTMENT_COUNT_DURATION_MS = 520;
const SCORE_REVEAL_HANDOFF_MS = 100;
const RANKING_REORDER_DELAY_MS = 500;
const GAME_WINNER_DURATION_MS = 4_600;

function rankingRows(
  game: GameSnapshot,
  players: PlayerSnapshot[],
  phase: ResultScorePhase = "adjusted",
) {
  const roundWinnerPlayerId = game.players[game.roundWinnerIndex]?.playerId;

  return game.players
    .toSorted((left, right) => {
      const pointsDifference =
        resultScoreState(left, phase).displayedTotal -
        resultScoreState(right, phase).displayedTotal;

      if (pointsDifference !== 0) return pointsDifference;
      return (
        (players.find((player) => player.playerId === left.playerId)?.seat ?? 0) -
        (players.find((player) => player.playerId === right.playerId)?.seat ?? 0)
      );
    })
    .map((playerState, index) => ({
      rank: index + 1,
      player: players.find((player) => player.playerId === playerState.playerId) ?? null,
      playerState,
      isRoundWinner: playerState.playerId === roundWinnerPlayerId,
    }));
}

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
            <span data-score-total className="relative inline-block">
              {showFlyingIndicator ? (
                <span
                  className="absolute top-1/2 right-[calc(100%+0.25rem)] -translate-y-1/2"
                  aria-hidden="true"
                >
                  <span data-flying-icon className="flying-score-plane block size-4 text-primary">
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

function WinnerCrown({ large = false }: { large?: boolean }) {
  const shouldReduceMotion = useShouldReduceMotion();

  return (
    <motion.span
      aria-hidden="true"
      className={cn(
        "absolute z-20 origin-bottom-left",
        large ? "-top-8 right-1 w-16" : "-top-2.5 -right-0.5 w-4",
      )}
      initial={
        shouldReduceMotion ? false : { opacity: 0, y: -16, rotate: large ? -12 : 2, scale: 0.5 }
      }
      animate={{ opacity: 1, y: 0, rotate: large ? 8 : 18, scale: 1 }}
      transition={{
        delay: shouldReduceMotion ? 0 : large ? 0.45 : 0.16,
        type: "spring",
        stiffness: 420,
        damping: 17,
      }}
    >
      <img src="/tide/crown.svg" alt="" width="32" height="24" className="w-full" />
    </motion.span>
  );
}

function GameWinnerTakeover({
  winner,
  special,
  isGameOver,
  onComplete,
}: {
  winner: PlayerSnapshot;
  special: WinningHand | null;
  isGameOver: boolean;
  onComplete: () => void;
}) {
  const shouldReduceMotion = useShouldReduceMotion();
  const announcement = isGameOver
    ? m.wins_game({ name: winner.name })
    : m.won_round({ name: winner.name });
  const completeTakeover = useEffectEvent(onComplete);

  useEffect(() => {
    void fireStreamingCelebrationConfetti({ durationMs: 3_200, delayMs: 260 });
    const timer = window.setTimeout(
      completeTakeover,
      shouldReduceMotion ? 2_000 : GAME_WINNER_DURATION_MS,
    );

    return () => window.clearTimeout(timer);
  }, [shouldReduceMotion]);

  return (
    <motion.div
      data-slot="game-winner-takeover"
      className="winner-spotlight fixed inset-0 z-100 isolate grid place-items-center overflow-y-auto p-6 text-center"
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0.15 : 0.38 }}
      role="status"
      aria-live="assertive"
      aria-label={special ? announcement + " · " + special.title : announcement}
    >
      <Coast />
      <motion.div
        className={cn(
          "champion relative z-10 flex min-w-0 flex-col items-center",
          special && "pt-8",
        )}
        initial={{ y: shouldReduceMotion ? 0 : 28, scale: shouldReduceMotion ? 1 : 0.82 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ delay: 0.12, type: "spring", stiffness: 240, damping: 20 }}
      >
        {!special && (
          <Caption className="mb-10 rounded-full bg-card px-5 py-2 font-extrabold tracking-winner text-brand uppercase shadow-tide">
            {m.match_champion()}
          </Caption>
        )}
        <div className="relative mb-7">
          <Avatar className={special ? "size-24 md:size-28" : "size-28 md:size-36"}>
            <SeatPortrait player={winner} />
          </Avatar>
          <WinnerCrown large />
        </div>
        {special ? <SpecialWinCards hand={special} /> : null}
        <motion.h1
          className="max-w-full font-heading text-4xl/none font-extrabold tracking-tight text-balance wrap-anywhere md:text-7xl/none"
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: shouldReduceMotion ? 0 : 0.42, duration: 0.45 }}
        >
          {special?.title ?? winner.name}
        </motion.h1>
        <P className="mt-4 max-w-full font-bold wrap-anywhere">{announcement}</P>
        <Button type="button" size="hero" className="pointer-events-auto mt-9" onClick={onComplete}>
          {isGameOver ? m.final_scores() : m.round_results()}
        </Button>
      </motion.div>
    </motion.div>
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

type RankingRow = ReturnType<typeof rankingRows>[number];
type ScoreRevealState = {
  key: string;
  phaseByPlayerId: Record<string, ResultScoreTimelinePhase>;
  hasReordered: boolean;
};

function scoreTimeline(game: GameSnapshot, players: PlayerSnapshot[]) {
  const timeline: { playerId: string; hasAdjustment: boolean }[] = [];

  for (const { playerState } of rankingRows(game, players, "previous")) {
    const previous = resultScoreState(playerState, "previous");
    const round = resultScoreState(playerState, "round");
    const adjusted = resultScoreState(playerState, "adjusted");

    if (
      previous.displayedTotal !== round.displayedTotal ||
      round.displayedTotal !== adjusted.displayedTotal
    ) {
      timeline.push({
        playerId: playerState.playerId,
        hasAdjustment: round.displayedTotal !== adjusted.displayedTotal,
      });
    }
  }

  return timeline;
}

function scoreValuesKey(gamePlayers: GameSnapshot["players"]) {
  let key = "";

  for (const player of gamePlayers) {
    key += `${player.playerId}:${player.totalPoints}:${player.pointsGained}:${player.unadjustedTotalPoints ?? ""}|`;
  }

  return key;
}

function adjustedScorePhases(gamePlayers: GameSnapshot["players"]) {
  const phases: Record<string, ResultScoreTimelinePhase> = {};

  for (const player of gamePlayers) phases[player.playerId] = "adjusted";

  return phases;
}

function useResultScoreReveal({
  game,
  players,
  shouldReduceMotion,
  winnerTakeover,
}: {
  game: GameSnapshot;
  players: PlayerSnapshot[];
  shouldReduceMotion: boolean;
  winnerTakeover: boolean;
}) {
  const scoreRevealKey = `${game.round}:${shouldReduceMotion}`;
  const scoreTimelineKey = `${scoreRevealKey}:${scoreValuesKey(game.players)}:${winnerTakeover ? "paused" : "active"}`;
  const [scoreReveal, setScoreReveal] = useState<ScoreRevealState>(() => ({
    key: scoreTimelineKey,
    phaseByPlayerId: {},
    hasReordered: false,
  }));
  const timeline = scoreTimeline(game, players);
  const scorePlayerIds = new Set(timeline.map(({ playerId }) => playerId));

  const revealState: ScoreRevealState = winnerTakeover
    ? { key: scoreTimelineKey, phaseByPlayerId: {}, hasReordered: false }
    : shouldReduceMotion
      ? {
          key: scoreTimelineKey,
          phaseByPlayerId: adjustedScorePhases(game.players),
          hasReordered: true,
        }
      : scoreReveal.key === scoreTimelineKey
        ? scoreReveal
        : { key: scoreTimelineKey, phaseByPlayerId: {}, hasReordered: false };

  const scheduleScoreReveal = useEffectEvent((activeScoreTimelineKey: string) => {
    const timers: number[] = [];
    let nextRevealAt = SCORE_REVEAL_DELAY_MS;
    let finalScoreAt = SCORE_REVEAL_DELAY_MS;

    function schedulePhase(playerId: string, phase: ResultScoreTimelinePhase, at: number) {
      timers.push(
        window.setTimeout(() => {
          setScoreReveal((current) => ({
            key: activeScoreTimelineKey,
            phaseByPlayerId: {
              ...(current.key === activeScoreTimelineKey ? current.phaseByPlayerId : {}),
              [playerId]: phase,
            },
            hasReordered: false,
          }));
        }, at),
      );
    }

    for (const { playerId, hasAdjustment } of timeline) {
      const revealAt = nextRevealAt;
      const roundAt = revealAt + SCORE_COUNT_DURATION_MS;
      const adjustingAt = roundAt + SCORE_ADJUSTMENT_HOLD_MS;
      const adjustedAt = hasAdjustment
        ? adjustingAt + SCORE_ADJUSTMENT_COUNT_DURATION_MS
        : adjustingAt;

      schedulePhase(playerId, "counting", revealAt);
      schedulePhase(playerId, "round", roundAt);
      if (hasAdjustment) schedulePhase(playerId, "adjusting", adjustingAt);
      schedulePhase(playerId, "adjusted", adjustedAt);

      finalScoreAt = adjustedAt;
      nextRevealAt = hasAdjustment
        ? adjustedAt + SCORE_REVEAL_HANDOFF_MS
        : revealAt + SCORE_REVEAL_STEP_MS;
    }

    timers.push(
      window.setTimeout(() => {
        setScoreReveal({
          key: activeScoreTimelineKey,
          phaseByPlayerId: adjustedScorePhases(game.players),
          hasReordered: true,
        });
      }, finalScoreAt + RANKING_REORDER_DELAY_MS),
    );

    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  });

  useEffect(() => {
    if (winnerTakeover || shouldReduceMotion) return;

    return scheduleScoreReveal(scoreTimelineKey);
  }, [scoreTimelineKey, shouldReduceMotion, winnerTakeover]);

  return { scorePlayerIds, scoreRevealKey, revealState };
}

function ResultsScoreTable({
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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>#</TableHead>
          <TableHead>{m.player()}</TableHead>
          <TableHead className="text-right">{m.cards()}</TableHead>
          <TableHead className="text-right">{m.score()}</TableHead>
          <TableHead className="text-right">{m.round()}</TableHead>
          {sessionWins && (
            <TableHead data-session-wins className="text-right">
              {m.wins()}
            </TableHead>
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
              <TableCell>
                <P size="sm" className={cn("font-medium", isRoundWinner && "text-primary")}>
                  {rank}
                </P>
              </TableCell>
              <TableCell>
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar
                    size="sm"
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

export function GameResultsView({
  room,
  game,
  players,
  playerId,
  dealChoice,
  onNextRoundReady,
  connected = true,
  rematchReadyPlayerIds,
  onBackToLobby,
  rematchAction,
  onChooseDealing,
  onSendEmote,
  social,
  onSendFriendRequest,
}: GameResultsViewProps) {
  const winner =
    room?.conclusion?.kind === "technical_abort" || room?.conclusion?.kind === "mutual_end"
      ? undefined
      : players.find(
          (player) =>
            player.playerId ===
            (room?.conclusion?.winnerPlayerId ?? game.players[game.roundWinnerIndex]?.playerId),
        );
  const isGameOver = room?.phase === "game_over";
  const nextRound = room?.nextRound;
  const conclusion = room?.conclusion;
  const hand = game.players[game.roundWinnerIndex]?.hand;
  const special = !conclusion && hand ? winningHand(hand) : null;
  const resultTitle =
    conclusion?.kind === "technical_abort"
      ? m.game_aborted()
      : conclusion?.kind === "mutual_end"
        ? m.game_ended()
        : isGameOver
          ? m.game_finished()
          : m.round_complete();
  const resultDescription =
    conclusion?.kind === "technical_abort"
      ? m.ended_reported_problem()
      : conclusion?.kind === "mutual_end"
        ? m.ended_by_agreement_description()
        : conclusion?.kind === "forfeit"
          ? m.wins_by_forfeit({ name: winner?.name ?? m.a_player() })
          : isGameOver
            ? m.wins_game({ name: winner?.name ?? m.a_player() })
            : m.won_round({ name: winner?.name ?? m.a_player() });
  const resultBadge =
    conclusion?.kind === "technical_abort"
      ? m.aborted()
      : conclusion?.kind === "mutual_end"
        ? m.no_winner()
        : isGameOver
          ? m.final()
          : m.complete();
  const celebratedRoundRef = useRef<string | null>(null);
  const celebrateRound = winner?.playerId === playerId && !isGameOver && !special;
  const shouldReduceMotion = useShouldReduceMotion();
  const winnerTakeoverKey =
    (isGameOver || special) && winner
      ? `${room?.code ?? "game"}:${game.round}:${winner.playerId}`
      : null;
  const [dismissedWinnerTakeoverKey, setDismissedWinnerTakeoverKey] = useState<string | null>(null);
  const winnerTakeover = Boolean(
    winnerTakeoverKey && winnerTakeoverKey !== dismissedWinnerTakeoverKey,
  );
  const { scorePlayerIds, scoreRevealKey, revealState } = useResultScoreReveal({
    game,
    players,
    shouldReduceMotion,
    winnerTakeover,
  });
  const visibleRows = rankingRows(
    game,
    players,
    shouldReduceMotion || revealState.hasReordered ? "adjusted" : "previous",
  );
  const completeWinnerTakeover = () => {
    setDismissedWinnerTakeoverKey(winnerTakeoverKey);
  };

  useEffect(() => {
    if (!celebrateRound || celebratedRoundRef.current === scoreRevealKey) return;

    celebratedRoundRef.current = scoreRevealKey;
    void fireCelebrationConfetti({ delayMs: 250 });
  }, [celebrateRound, scoreRevealKey]);

  const mobile = useIsMobile();
  const nextDeal = !isGameOver && !winnerTakeover && dealChoice.pendingDealChoice;
  const waitingForDeal = nextDeal && !dealChoice.isDealChooser;
  const scoreTable = (
    <ResultsScoreTable
      special={special}
      rows={visibleRows}
      sessionWins={room?.sessionWins}
      revealState={revealState}
      scorePlayerIds={scorePlayerIds}
      shouldReduceMotion={shouldReduceMotion}
    />
  );
  const scoreSheet = (
    <div className="result-screen" inert={winnerTakeover}>
      <div className="result-players">
        <GameBoardPlayers
          players={players}
          game={game}
          showTurnIndicator={false}
          readyPlayerIds={isGameOver ? rematchReadyPlayerIds : nextRound?.readyPlayerIds}
          dealerIndex={dealChoice.pendingDealChoice?.dealerIndex}
          onSendEmote={onSendEmote}
          currentPlayerId={playerId}
          social={social}
          onSendFriendRequest={onSendFriendRequest}
        />
      </div>
      <Card className="min-w-0" data-results>
        <CardHeader>
          <div className="result-heading">
            {winner ? <img src="/tide/trophy.svg" alt="" width={54} height={54} /> : null}
            <div className="min-w-0 flex-1">
              <CardTitle>{special?.title ?? resultTitle}</CardTitle>
              <CardDescription>{resultDescription}</CardDescription>
            </div>
            <Badge variant={isGameOver ? "default" : "secondary"}>{resultBadge}</Badge>
          </div>
        </CardHeader>
        <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div className="grid content-start gap-4">
            {scoreTable}
            {waitingForDeal ? (
              <P
                size="sm"
                role="status"
                className="text-center font-semibold text-muted-foreground"
              >
                {m.waiting_for_deal_chooser({
                  name: dealChoice.dealChooserName ?? m.deal_chooser_fallback(),
                })}
                {" · "}
                {m.dealer_named({ name: players[nextDeal.dealerIndex]?.name ?? m.a_player() })}
              </P>
            ) : null}
          </div>
        </CardContent>
        {isGameOver ? (
          <CardFooter className="shrink-0 justify-end">
            {rematchAction}
            <Button
              type="button"
              size="lg"
              variant={rematchAction ? "outline" : "default"}
              onClick={onBackToLobby}
            >
              <HugeiconsIcon icon={Home01Icon} data-icon="inline-start" />
              {m.back_to_lobby()}
            </Button>
          </CardFooter>
        ) : !dealChoice.pendingDealChoice &&
          nextRound &&
          onNextRoundReady &&
          players.some((player) => player.playerId === playerId && !player.forfeited) ? (
          <CardFooter className="shrink-0">
            <ReadyButton
              key={nextRound.round}
              offer={nextRound}
              playerId={playerId}
              total={players.filter((player) => !player.forfeited).length}
              connected={connected}
              onReady={(gameId, ready) => onNextRoundReady(gameId, nextRound.round, ready)}
            />
          </CardFooter>
        ) : null}
      </Card>
    </div>
  );
  if (nextDeal && dealChoice.isDealChooser) {
    return (
      <div className="lobby-layout round-deal" data-choosing={mobile || undefined}>
        <DealChoicePanel
          players={players}
          dealChoice={dealChoice}
          onChooseDealing={onChooseDealing}
        />
        {mobile ? (
          <DealSummary
            title={m.results()}
            icon={<HugeiconsIcon icon={RankingIcon} />}
            description={resultDescription}
            onSendEmote={onSendEmote}
          >
            <div className="min-w-0" data-results>
              {scoreTable}
            </div>
          </DealSummary>
        ) : (
          scoreSheet
        )}
      </div>
    );
  }
  return (
    <>
      <AnimatePresence>
        {winnerTakeover && winner ? (
          <GameWinnerTakeover
            key={winnerTakeoverKey ?? winner.playerId}
            winner={winner}
            special={special}
            isGameOver={isGameOver}
            onComplete={completeWinnerTakeover}
          />
        ) : null}
      </AnimatePresence>

      {scoreSheet}
    </>
  );
}
