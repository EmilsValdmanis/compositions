import { handPoints, newDeck, cardsEqual, isCompleteDraftComposition } from "@compositions/game";
import type {
  CardSnapshot,
  CompositionSnapshot,
  DraftCompositionSnapshot,
  GameSnapshot,
  RoomSnapshot,
  TablePlayRequest,
} from "@compositions/protocol";

export const previewGameId = "0b853fbb-32ac-4c9e-b88a-c71640a898e9";
export type DevViewMode = "start" | "board" | "deal" | "results" | "cards";
export type DevResultsMode = "round" | "game";

function cloneCards(cards: CardSnapshot[]) {
  return cards.map((card) => ({ ...card }));
}

function cloneComposition(composition: CompositionSnapshot) {
  return {
    ...composition,
    cards: cloneCards(composition.cards),
    jokerRepresentations: composition.jokerRepresentations
      ? Object.fromEntries(
          Object.entries(composition.jokerRepresentations).map(([key, cards]) => [
            key,
            cloneCards(cards),
          ]),
        )
      : undefined,
  };
}

function cloneDrafts(drafts: DraftCompositionSnapshot[] | undefined) {
  return drafts?.map((draft) => ({
    ...draft,
    cardPlacements: draft.cardPlacements?.map((placement) => ({ ...placement })),
    cards: cloneCards(draft.cards),
  }));
}

export function cloneGame(game: GameSnapshot): GameSnapshot {
  return {
    ...game,
    turn: { ...game.turn },
    players: game.players.map((player) => ({
      ...player,
      hand: player.hand ? cloneCards(player.hand) : undefined,
    })),
    hand: cloneCards(game.hand),
    discardPile: cloneCards(game.discardPile),
    activeCompositions: game.activeCompositions.map(cloneComposition),
    turnActivity: game.turnActivity
      ? {
          ...game.turnActivity,
          baselineCompositions: game.turnActivity.baselineCompositions?.map(cloneComposition),
          draftCompositions: cloneDrafts(game.turnActivity.draftCompositions),
          compositionActivities: game.turnActivity.compositionActivities?.map((activity) => ({
            ...activity,
            cardActivities: activity.cardActivities ? { ...activity.cardActivities } : undefined,
          })),
        }
      : undefined,
  };
}

export function cloneRoom(room: RoomSnapshot): RoomSnapshot {
  return {
    ...room,
    pendingDealChoice: room.pendingDealChoice ? { ...room.pendingDealChoice } : undefined,
    players: room.players.map((player) => ({ ...player })),
  };
}

const leftoverHandsByPlayerId: Record<string, CardSnapshot[]> = {
  "player-avery": [],
  "player-blair": [
    { rank: 3, suit: 0 },
    { rank: 6, suit: 2 },
    { rank: 11, suit: 3 },
    { isJoker: true },
    { rank: 13, suit: 0 },
    { rank: 1, suit: 1 },
  ],
  "player-casey": [
    { rank: 2, suit: 3 },
    { rank: 7, suit: 0 },
    { rank: 10, suit: 1 },
    { rank: 12, suit: 2 },
    { rank: 4, suit: 0 },
    { rank: 8, suit: 3 },
    { rank: 9, suit: 1 },
    { rank: 5, suit: 2 },
    { rank: 6, suit: 0 },
  ],
  "player-devon": [{ rank: 1, suit: 0 }],
};

export function revealLeftoverHands(game: GameSnapshot, final: boolean): GameSnapshot {
  return {
    ...game,
    players: game.players.map((player) => {
      const hand = leftoverHandsByPlayerId[player.playerId];

      if (!hand) {
        return player;
      }

      const pointsGained = handPoints(hand);
      // The round preview shows Casey flying back to Blair's score. In the
      // final standings all three opponents have crossed 100.
      const totalPoints =
        final && hand.length
          ? 100 + pointsGained
          : player.playerId === "player-blair"
            ? player.totalPoints + pointsGained
            : player.totalPoints;
      return {
        ...player,
        pointsGained,
        totalPoints,
        unadjustedTotalPoints: final ? undefined : player.unadjustedTotalPoints,
        hand: cloneCards(hand),
        handCount: hand.length,
      };
    }),
  };
}

export function drawFromDeck(game: GameSnapshot) {
  if (game.drawPileCount <= 0 || game.turn.hasDrawn) {
    return game;
  }

  const nextRank = ((game.turn.number + game.round + game.hand.length) % 13) + 1;
  const nextSuit = (game.turn.playerIndex + game.hand.length) % 4;

  return {
    ...game,
    hand: [...game.hand, { rank: nextRank, suit: nextSuit }],
    drawPileCount: Math.max(0, game.drawPileCount - 1),
    turn: {
      ...game.turn,
      hasDrawn: true,
    },
  };
}

export function drawFromDiscard(game: GameSnapshot) {
  const [topDiscard, ...remainingDiscard] = game.discardPile;
  if (game.turn.hasDrawn || !topDiscard) return game;

  return {
    ...game,
    hand: [...game.hand, topDiscard],
    discardPile: remainingDiscard,
    turn: {
      ...game.turn,
      hasDrawn: true,
      mustUseDiscardDraw: true,
    },
  };
}

export function discardFromHand(game: GameSnapshot, cardIndex: number, expectedCard: CardSnapshot) {
  if (!game.turn.hasDrawn) {
    return game;
  }

  const selected = game.hand[cardIndex];
  if (!selected || !cardsEqual(selected, expectedCard)) {
    cardIndex = game.hand.findIndex((card) => cardsEqual(card, expectedCard));
  }
  if (cardIndex < 0) {
    return game;
  }

  const nextHand = [...game.hand];
  const [discardedCard] = nextHand.splice(cardIndex, 1);
  const nextDiscardPile = cloneCards(game.discardPile);
  const remainingCompositions = game.activeCompositions.filter((composition) => {
    if (!composition.complete) return true;

    for (let index = composition.cards.length - 1; index >= 0; index -= 1) {
      const card = composition.cards[index];
      if (card) nextDiscardPile.unshift({ ...card });
    }
    return false;
  });
  if (discardedCard) nextDiscardPile.unshift(discardedCard);
  const nextPlayerIndex = (game.turn.playerIndex + 1) % game.players.length;
  const nextPlayer = game.players[nextPlayerIndex];

  return {
    ...game,
    hand: nextHand,
    drawPileCount: game.drawPileCount || nextDiscardPile.length - 1,
    discardPile: game.drawPileCount ? nextDiscardPile : nextDiscardPile.slice(0, 1),
    activeCompositions: remainingCompositions,
    turn: {
      ...game.turn,
      number: game.turn.number + 1,
      playerIndex: nextPlayerIndex,
      playerId: nextPlayer?.playerId,
      hasDrawn: false,
      mustUseDiscardDraw: false,
    },
  };
}

export function applyTablePlay(game: GameSnapshot, play: TablePlayRequest) {
  const nextHand = [...game.hand];

  function removeCard(card: CardSnapshot) {
    const index = nextHand.findIndex((item) => cardsEqual(item, card));

    if (index >= 0) {
      nextHand.splice(index, 1);
    }
  }

  const nextCompositions = game.activeCompositions.map(cloneComposition);

  for (const composition of play.compositions) {
    composition.cards.forEach(removeCard);
    nextCompositions.push({
      type: "run",
      cards: cloneCards(composition.cards),
      points: composition.cards.length * 10,
      complete: isCompleteDraftComposition(composition.cards),
      jokerRepresentations: undefined,
    });
  }

  for (const addition of play.additions) {
    addition.cards.forEach(removeCard);
    const target = nextCompositions[addition.compositionIndex];
    if (target) {
      const insertIndex = addition.insertIndex ?? target.cards.length;
      target.cards.splice(insertIndex, 0, ...cloneCards(addition.cards));
      target.points += addition.cards.length * 5;
      target.complete = isCompleteDraftComposition(target.cards, target.type);
    }
  }

  for (const reclaim of play.reclaims) {
    removeCard(reclaim.replacementCard);
    const target = nextCompositions[reclaim.compositionIndex];
    if (!target || !target.cards[reclaim.jokerIndex]?.isJoker) {
      continue;
    }

    target.jokerRepresentations = {
      ...target.jokerRepresentations,
      [reclaim.jokerIndex]: [reclaim.replacementCard],
    };
  }

  return {
    ...game,
    hand: nextHand,
    activeCompositions: nextCompositions,
  };
}

export type DevPreview =
  | DevViewMode
  | "lobby"
  | "member"
  | "recycle"
  | "opening"
  | "draw"
  | "busy"
  | "winner"
  | "watch"
  | "spectate";

export function previewGame(game: GameSnapshot, preview?: DevPreview) {
  const snapshot = cloneGame(game);
  if (preview === "board" || preview === "draw" || preview === "opening" || preview === "recycle") {
    snapshot.activeCompositions = snapshot.activeCompositions.slice(2, 4);
    snapshot.turn.hasDrawn = preview === "board" || preview === "recycle";
    snapshot.hand = snapshot.hand.slice(0, snapshot.turn.hasDrawn ? 13 : 12);
    snapshot.turnActivity = undefined;
  }
  if (preview === "recycle") {
    snapshot.drawPileCount = 0;
    snapshot.discardPile = newDeck().slice(5, 41);
    snapshot.players[2] = { ...snapshot.players[2]!, forfeited: true, handCount: 0 };
  }
  if (preview === "opening") {
    snapshot.round = 1;
    snapshot.turn.number = 1;
    snapshot.activeCompositions = [];
    snapshot.drawPileCount = 59;
    snapshot.discardPile = snapshot.discardPile.slice(0, 1);
    for (const player of snapshot.players) {
      player.handCount = 12;
      player.totalPoints = 0;
      player.hasOpened = false;
    }
  }
  if (preview === "spectate") snapshot.hand = [];
  return snapshot;
}
