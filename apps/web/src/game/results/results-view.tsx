import { useIsMobile } from "#/hooks/use-mobile";
import { DealSummary } from "#/game/deal/deal-summary";
import { ReadyButton } from "#/game/ready-button";
import RankingIcon from "@hugeicons/core-free-icons/RankingIcon";
import { winningHand } from "./special-win";
import { type ReactNode, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import Home01Icon from "@hugeicons/core-free-icons/Home01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { CompletedGameSnapshot } from "#/realtime/game-lobby-state";
import type {
  DealingChoiceRequest,
  GameSnapshot,
  PlayerSnapshot,
  SocialState,
} from "@compositions/protocol";
import { DealChoicePanel, type DealChoiceState } from "#/game/deal/deal-choice-panel";
import { GameBoardPlayers } from "#/game/players/game-board-players";
import { Badge } from "#/components/ui/badge";
import { LobbyLayout } from "../lobby/lobby-layout";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import { P } from "#/components/typography";
import { celebrateWin } from "./confetti";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { rankingRows } from "./results-state";
import { GameWinnerTakeover } from "./winner";
import { useResultScoreReveal } from "./use-score-reveal";
import { ResultsScoreTable } from "./score-table";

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
const GAME_WINNER_DURATION_MS = 4_600;

const resultActions =
  "shrink-0 has-[.ready-action]:items-start has-[.ready-action]:justify-between";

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
  const shouldReduceMotion = useShouldReduceMotion();
  const winnerKey = winner ? `${room?.code ?? "game"}:${game.round}:${winner.playerId}` : null;
  const winnerTakeoverKey = isGameOver || special ? winnerKey : null;
  const [dismissed, setDismissed] = useState<{ key: string; reason: "timeout" | "skip" }>();
  const dismissal = dismissed?.key === winnerTakeoverKey ? dismissed.reason : undefined;
  const winnerTakeover = winnerTakeoverKey !== null && !dismissal;
  // Cancel the timer on skip, before AnimatePresence finishes the exit.
  useEffect(() => {
    if (!winnerTakeover) return;
    const timer = window.setTimeout(
      () => setDismissed({ key: winnerTakeoverKey, reason: "timeout" }),
      shouldReduceMotion ? 2_000 : GAME_WINNER_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [winnerTakeover, winnerTakeoverKey, shouldReduceMotion]);

  // Automatic dismissal can be early with reduced motion. Only an explicit skip cuts the sound.
  const celebrationKey = dismissal === "skip" ? null : winnerKey;
  const mode = winnerTakeoverKey ? "stream" : winner?.playerId === playerId ? "burst" : "sound";
  useEffect(() => {
    if (!celebrationKey) return;
    const controller = new AbortController();
    void celebrateWin({ mode, gameOver: isGameOver, signal: controller.signal });
    return () => controller.abort();
  }, [celebrationKey, mode, isGameOver]);

  const { scorePlayerIds, revealState } = useResultScoreReveal({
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
    <div
      data-slot="result-screen"
      className="m-auto flex w-full max-w-[46rem] min-w-0 flex-col gap-results px-1 pt-1 pb-3 inert:invisible [@media(height<43rem)]:gap-3.5 [@media(height<43rem)]:pt-0.5 [@media(height<43rem)]:pb-2"
      inert={winnerTakeover}
    >
      <div className="@container/board pt-1.5">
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
      <Card
        className="@container/score-sheet min-w-0 [@media(39rem<=height<43rem)]:[--card-spacing:0.8125rem] compact-height:[--card-spacing:0.6875rem]"
        data-results
      >
        <CardHeader>
          <div className="flex items-center gap-4 text-balance wrap-anywhere @max-lg/score-sheet:gap-2.5">
            {winner ? (
              <img
                className="@max-lg/score-sheet:size-10"
                src="/tide/trophy.svg"
                alt=""
                width={54}
                height={54}
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <CardTitle variant="label">{special?.title ?? resultTitle}</CardTitle>
              <CardDescription variant="headline">{resultDescription}</CardDescription>
            </div>
            <Badge
              className="@max-lg/score-sheet:hidden"
              variant={isGameOver ? "default" : "secondary"}
            >
              {resultBadge}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div className="grid grid-cols-1 content-start gap-4">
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
          <CardFooter layout="spread" className={cn(resultActions, "justify-end")}>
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
          <CardFooter layout="spread" className={resultActions}>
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
      <LobbyLayout round compact={mobile}>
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
            <div className="@container/score-sheet min-w-0" data-results>
              {scoreTable}
            </div>
          </DealSummary>
        ) : (
          scoreSheet
        )}
      </LobbyLayout>
    );
  }
  return (
    <>
      <AnimatePresence>
        {winnerTakeover && winner ? (
          <GameWinnerTakeover
            key={winnerTakeoverKey}
            winner={winner}
            special={special}
            isGameOver={isGameOver}
            onComplete={() => setDismissed({ key: winnerTakeoverKey, reason: "skip" })}
          />
        ) : null}
      </AnimatePresence>

      {scoreSheet}
    </>
  );
}
