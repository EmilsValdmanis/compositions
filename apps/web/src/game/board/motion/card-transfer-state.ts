import { findNewHandEntry } from "#/game/board/hand-order";
import { buildHandEntries, FACE_DOWN_CARD, type DisplayCard } from "#/game/cards/card";
import { cardsEqual } from "@compositions/game";
import { type CardSnapshot, type GameSnapshot } from "@compositions/protocol";

export type CardTransfer = {
  actorPlayerId: string;
  card: DisplayCard;
  faceDown: boolean;
  source: "deck" | "discard" | "player";
  target: "discard" | "player";
};

export type CompletedCompositionCollection = {
  actorPlayerId: string;
  collectedCards: CardSnapshot[];
  discardCard: CardSnapshot;
  previousTopDiscard: CardSnapshot | null;
};

function cardListsEqual(left: CardSnapshot[], right: CardSnapshot[]) {
  return (
    left.length === right.length &&
    left.every((card, index) => right[index] !== undefined && cardsEqual(card, right[index]))
  );
}

function playerHandCount(game: GameSnapshot, playerId: string) {
  return game.players.find((player) => player.playerId === playerId)?.handCount;
}

function sameTurn(previous: GameSnapshot, current: GameSnapshot) {
  return (
    previous.round === current.round &&
    previous.turn.number === current.turn.number &&
    previous.turn.playerId === current.turn.playerId
  );
}

// Only the new discard stays face up. A forfeit also grows the deck, but
// never consumes the old pile and leaves the forfeiting seat inactive.
export function recycledDeck(previous: GameSnapshot, current: GameSnapshot) {
  return (
    previous.round === current.round &&
    previous.turn.hasDrawn &&
    current.turn.number === previous.turn.number + 1 &&
    previous.drawPileCount === 0 &&
    current.drawPileCount > 0 &&
    current.drawPileCount >= previous.discardPile.length &&
    current.discardPile.length === 1 &&
    !current.players[previous.turn.playerIndex]?.forfeited
  );
}

export function inferCompletedCompositionCollection(
  previous: GameSnapshot,
  current: GameSnapshot,
): CompletedCompositionCollection | null {
  const addedCardCount = current.discardPile.length - previous.discardPile.length;
  const discardCard = current.discardPile[0];
  const actorPlayerId = previous.turn.playerId;

  if (!actorPlayerId || previous.round !== current.round || !discardCard || addedCardCount <= 1) {
    return null;
  }

  if (!cardListsEqual(current.discardPile.slice(addedCardCount), previous.discardPile)) {
    return null;
  }

  return {
    actorPlayerId,
    collectedCards: current.discardPile.slice(1, addedCardCount),
    discardCard,
    previousTopDiscard: previous.discardPile[0] ?? null,
  };
}

export type TapAction = { source: "deck" | "discard" } | { source: "player"; card: CardSnapshot };

export function inferTappedTransfer(
  previous: GameSnapshot,
  current: GameSnapshot,
  action: TapAction,
): (CardTransfer & { handKey?: string }) | null {
  const actorPlayerId = previous.turn.playerId;
  if (!actorPlayerId || previous.round !== current.round) return null;
  if (action.source === "player") {
    const top = current.discardPile[0];
    // Completed groups have their own collection sequence.
    if (
      sameTurn(previous, current) ||
      (current.discardPile.length !== previous.discardPile.length + 1 &&
        !recycledDeck(previous, current)) ||
      !top ||
      !cardsEqual(top, action.card)
    )
      return null;
    return { source: action.source, target: "discard", actorPlayerId, card: top, faceDown: false };
  }
  if (
    !sameTurn(previous, current) ||
    previous.turn.hasDrawn ||
    !current.turn.hasDrawn ||
    current.hand.length !== previous.hand.length + 1
  )
    return null;
  const entry = findNewHandEntry(buildHandEntries(previous.hand), buildHandEntries(current.hand));
  return entry
    ? {
        source: action.source,
        target: "player",
        actorPlayerId,
        card: entry.card,
        faceDown: false,
        handKey: entry.key,
      }
    : null;
}

export function inferCardTransfer(
  previous: GameSnapshot,
  current: GameSnapshot,
  viewerPlayerId: string,
): CardTransfer | null {
  const previousActorId = previous.turn.playerId;
  const currentActorId = current.turn.playerId;

  if (
    currentActorId &&
    currentActorId !== viewerPlayerId &&
    sameTurn(previous, current) &&
    !previous.turn.hasDrawn &&
    current.turn.hasDrawn &&
    playerHandCount(current, currentActorId) ===
      (playerHandCount(previous, currentActorId) ?? 0) + 1
  ) {
    const drawSource =
      current.turnActivity?.drawSource ??
      (current.drawPileCount < previous.drawPileCount ? "deck" : "discard");

    if (drawSource === "discard") {
      const card = previous.discardPile[0];
      return card
        ? {
            actorPlayerId: currentActorId,
            card,
            faceDown: false,
            source: "discard",
            target: "player",
          }
        : null;
    }

    return {
      actorPlayerId: currentActorId,
      card: FACE_DOWN_CARD,
      faceDown: true,
      source: "deck",
      target: "player",
    };
  }

  const placedDiscard = current.discardPile[0];
  if (
    previousActorId &&
    previousActorId !== viewerPlayerId &&
    previous.round === current.round &&
    !sameTurn(previous, current) &&
    placedDiscard &&
    (current.discardPile.length > previous.discardPile.length || recycledDeck(previous, current))
  ) {
    return {
      actorPlayerId: previousActorId,
      card: placedDiscard,
      faceDown: false,
      source: "player",
      target: "discard",
    };
  }

  return null;
}
