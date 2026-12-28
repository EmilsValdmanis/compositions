import { useEffect, useEffectEvent, useState } from "react";
import type { GameSnapshot, PlayerSnapshot } from "@compositions/protocol";
import { resultScoreState, type ResultScorePhase, rankingRows } from "./results-state";

export type ResultScoreTimelinePhase = ResultScorePhase | "counting" | "adjusting";

const SCORE_REVEAL_DELAY_MS = 700;
const SCORE_REVEAL_STEP_MS = 1_000;
export const SCORE_COUNT_DURATION_MS = 620;
const SCORE_ADJUSTMENT_HOLD_MS = 180;
export const SCORE_ADJUSTMENT_COUNT_DURATION_MS = 520;
const SCORE_REVEAL_HANDOFF_MS = 100;
const RANKING_REORDER_DELAY_MS = 500;
export type ScoreRevealState = {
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

export function useResultScoreReveal({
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

  return { scorePlayerIds, revealState };
}
