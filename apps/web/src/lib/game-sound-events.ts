import { useEffect, useRef } from "react";
import {
  inferCompletedCompositionCollection,
  recycledDeck,
} from "#/components/game/card-transfer-state";
import { type LobbyState } from "#/lib/game-lobby-state";
import { type GameSound, playGameSound } from "#/lib/game-sounds";

type SoundEventState = Pick<LobbyState, "room" | "game" | "playerId" | "lastError" | "lastErrorId">;

function playerIds(state: SoundEventState) {
  return new Set(state.room?.players.map((player) => player.playerId) ?? []);
}

function compositionActivitySignature(state: SoundEventState) {
  return JSON.stringify(state.game?.turnActivity?.compositionActivities ?? []);
}

function hasJokerReclaimActivity(state: SoundEventState) {
  return (state.game?.turnActivity?.compositionActivities ?? []).some(
    (composition) =>
      composition.kind === "joker_reclaim" ||
      Object.values(composition.cardActivities ?? {}).some(
        (activity) => activity.kind === "joker_reclaim",
      ),
  );
}

export function gameSoundsForStateChange(
  previous: SoundEventState,
  current: SoundEventState,
): GameSound[] {
  const sounds: GameSound[] = [];

  if (current.lastError && current.lastErrorId !== previous.lastErrorId) {
    sounds.push("invalid-action");
  }

  const isSameRoom = Boolean(
    previous.room?.code && current.room?.code && previous.room.code === current.room.code,
  );

  if (!isSameRoom) {
    return sounds;
  }

  const before = previous.room;
  const room = current.room;
  const choosing = room?.pendingDealChoice?.chooserPlayerId === current.playerId;
  if (choosing && before?.pendingDealChoice?.chooserPlayerId !== current.playerId)
    sounds.push("deal-choice");

  const offer = room?.rematch ?? room?.nextRound;
  const priorOffer = before?.rematch ?? before?.nextRound;
  if (
    (room?.endProposal && room.endProposal.id !== before?.endProposal?.id) ||
    (offer &&
      (offer.gameId !== priorOffer?.gameId ||
        offer.readyPlayerIds.length > (priorOffer?.readyPlayerIds.length ?? 0))) ||
    (priorOffer && room?.pendingDealChoice?.fromVote && !choosing) ||
    (before?.endProposal &&
      (room?.conclusion?.kind === "mutual_end" || room?.conclusion?.kind === "technical_abort"))
  )
    sounds.push("vote");

  const previousPlayerIds = playerIds(previous);
  const currentPlayerIds = playerIds(current);

  if ([...currentPlayerIds].some((playerId) => !previousPlayerIds.has(playerId))) {
    sounds.push("player-joined");
  }
  if ([...previousPlayerIds].some((playerId) => !currentPlayerIds.has(playerId))) {
    sounds.push("player-left");
  }

  if (current.room?.phase === "game_over" && previous.room?.phase !== "game_over") {
    sounds.push("game-win");
  } else if (current.room?.phase === "round_over" && previous.room?.phase !== "round_over") {
    sounds.push("round-win");
  }

  if (!previous.game || !current.game || previous.game.round !== current.game.round) {
    if (current.room?.phase === "in_progress" && current.game?.turn.playerId === current.playerId) {
      sounds.push("turn-start");
    }
    return sounds;
  }

  if (
    previous.game.turn.number === current.game.turn.number &&
    !previous.game.turn.hasDrawn &&
    current.game.turn.hasDrawn
  ) {
    sounds.push("card-draw");
  }

  const recycled = recycledDeck(previous.game, current.game);
  if (recycled) sounds.push("deck-recycle");
  if (
    inferCompletedCompositionCollection(previous.game, current.game) ||
    (recycled && current.game.drawPileCount > previous.game.discardPile.length)
  )
    sounds.push("composition-sweep");

  if (previous.game.turn.number !== current.game.turn.number) {
    const previousSeat = previous.game.turn.playerIndex;
    const player = current.game.players[previousSeat];
    const lastCard =
      current.room?.phase === "in_progress" &&
      current.game.turn.number === previous.game.turn.number + 1 &&
      player?.handCount === 1 &&
      !player.forfeited &&
      (previous.game.players[previousSeat]?.handCount ?? 0) > 1;
    sounds.push(lastCard ? "last-card" : "card-discard");
    if (current.room?.phase === "in_progress" && current.game.turn.playerId === current.playerId) {
      sounds.push("turn-start");
    }
  }

  if (
    (current.game.turnActivity?.compositionActivities?.length ?? 0) > 0 &&
    compositionActivitySignature(previous) !== compositionActivitySignature(current)
  ) {
    const createdComposition =
      current.game.activeCompositions.length > previous.game.activeCompositions.length;
    const reclaimedJoker = hasJokerReclaimActivity(current);

    if (createdComposition) {
      sounds.push("composition-create");
    }
    if (reclaimedJoker) {
      sounds.push("joker-reclaim");
    }
    if (!createdComposition && !reclaimedJoker) {
      sounds.push("card-place");
    }
  }

  return sounds;
}

export function useGameSoundEvents(state: SoundEventState) {
  const previousStateRef = useRef(state);

  useEffect(() => {
    const previousState = previousStateRef.current;
    previousStateRef.current = state;

    for (const sound of gameSoundsForStateChange(previousState, state)) {
      playGameSound(sound, "room");
    }
  }, [state]);
}
