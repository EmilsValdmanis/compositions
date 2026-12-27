import { describe, expect, it } from "bun:test";
import {
  buildCardTransferKeyframes,
  tapKeyframes,
  CARD_TRANSFER_PLAYER_SCALE,
} from "#/components/game/card-transfer-animation";
import {
  inferCardTransfer,
  inferTappedTransfer,
  inferCompletedCompositionCollection,
  recycledDeck,
} from "#/components/game/card-transfer-state";
import { buildCompletedCardCollectionKeyframes } from "#/components/game/completed-composition-animation";
import { type GameSnapshot } from "@compositions/protocol";

function game(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    phase: 1,
    round: 1,
    dealerIndex: 0,
    roundWinnerIndex: -1,
    turn: {
      number: 4,
      playerIndex: 1,
      playerId: "other-player",
      hasDrawn: false,
      mustUseDiscardDraw: false,
    },
    players: [
      {
        playerId: "viewer",
        handCount: 9,
        totalPoints: 0,
        pointsGained: 0,
        hasOpened: false,
      },
      {
        playerId: "other-player",
        handCount: 9,
        totalPoints: 0,
        pointsGained: 0,
        hasOpened: false,
      },
    ],
    hand: [],
    drawPileCount: 20,
    discardPile: [{ rank: 7, suit: 1 }],
    activeCompositions: [],
    ...overrides,
  };
}

describe("confirmed tap animations", () => {
  it("uses the new occurrence of a duplicate even when the visible hand is sorted", () => {
    const card = { suit: 2, rank: 7 };
    const before = game({ hand: [card, { rank: 5, suit: 0 }] });
    const after = {
      ...before,
      hand: [card, card, before.hand[1]!],
      turn: { ...before.turn, hasDrawn: true },
    };
    expect(inferTappedTransfer(before, before, { source: "deck" })).toBeNull();
    expect(inferTappedTransfer(before, after, { source: "deck" })).toMatchObject({
      source: "deck",
      card,
      handKey: "7-2-2",
      faceDown: false,
    });
    expect(inferTappedTransfer(before, { ...after, round: 2 }, { source: "deck" })).toBeNull();
  });

  it("animates only the confirmed discard, leaving full collections to their own animation", () => {
    const card = { suit: 1, rank: 4 };
    const before = game({ hand: [card] });
    const after = {
      ...before,
      turn: { ...before.turn, number: 5 },
      discardPile: [card, ...before.discardPile],
    };
    const action = { source: "player" as const, card };
    expect(inferTappedTransfer(before, after, action)).toMatchObject({
      source: "player",
      target: "discard",
      card,
    });
    expect(inferTappedTransfer(before, before, action)).toBeNull();
    expect(
      inferTappedTransfer(before, after, { source: "player", card: { suit: 1, rank: 3 } }),
    ).toBeNull();
    expect(
      inferTappedTransfer(
        before,
        { ...after, discardPile: [card, card, ...before.discardPile] },
        action,
      ),
    ).toBeNull();
  });

  it("only flips the hidden draw source and lands at the measured size", () => {
    const delta = { translateX: 85, translateY: 280 };
    const draw = tapKeyframes({ ...delta, source: "deck" }, 1.4);
    expect(draw[0]?.transform).toContain("rotateY(-180deg)");
    expect(String(draw.at(-1)?.transform).replaceAll(" ", "")).toContain(
      "translate3d(85px,280px,0)",
    );
    expect(draw.at(-1)?.transform).toContain("scale(1.4)");
    const discard = tapKeyframes({ ...delta, source: "discard" }, 1.1);
    expect(discard[0]?.transform).toContain("rotateY(0deg)");
  });
});

describe("inferCardTransfer", () => {
  it("keeps local and remote discard flights when the old pile becomes the deck", () => {
    const before = game({
      drawPileCount: 0,
      discardPile: [
        { rank: 7, suit: 1 },
        { rank: 9, suit: 1 },
      ],
      turn: { ...game().turn, hasDrawn: true },
    });
    const card = { rank: 8, suit: 2 };
    const after = game({
      drawPileCount: 2,
      discardPile: [card],
      turn: { ...before.turn, hasDrawn: false, number: 5, playerId: "viewer" },
    });
    expect(recycledDeck(before, after)).toBe(true);
    expect(inferTappedTransfer(before, after, { source: "player", card })?.card).toEqual(card);
    expect(inferCardTransfer(before, after, "viewer")?.card).toEqual(card);
    expect(recycledDeck(before, { ...after, round: 2 })).toBe(false);
    expect(
      recycledDeck(before, {
        ...after,
        players: after.players.map((p) => ({ ...p, forfeited: p.playerId === "other-player" })),
      }),
    ).toBe(false);
  });

  it("keeps deck draws face down while moving them to the active player", () => {
    const previous = game();
    const current = game({
      drawPileCount: 19,
      turn: { ...previous.turn, hasDrawn: true },
      players: previous.players.map((player) =>
        player.playerId === "other-player" ? { ...player, handCount: 10 } : player,
      ),
      turnActivity: {
        playerId: "other-player",
        round: 1,
        turnNumber: 4,
        drawSource: "deck",
      },
    });

    expect(inferCardTransfer(previous, current, "viewer")).toMatchObject({
      actorPlayerId: "other-player",
      faceDown: true,
      source: "deck",
      target: "player",
    });
  });

  it("uses the public top card for a discard-pile draw", () => {
    const previous = game();
    const current = game({
      discardPile: [],
      turn: { ...previous.turn, hasDrawn: true, mustUseDiscardDraw: true },
      players: previous.players.map((player) =>
        player.playerId === "other-player" ? { ...player, handCount: 10 } : player,
      ),
      turnActivity: {
        playerId: "other-player",
        round: 1,
        turnNumber: 4,
        drawSource: "discard",
      },
    });

    expect(inferCardTransfer(previous, current, "viewer")).toEqual({
      actorPlayerId: "other-player",
      card: { rank: 7, suit: 1 },
      faceDown: false,
      source: "discard",
      target: "player",
    });
  });

  it("moves a newly placed discard from the outgoing player to the pile", () => {
    const previous = game({
      turn: { ...game().turn, hasDrawn: true },
    });
    const current = game({
      turn: {
        ...previous.turn,
        number: 5,
        playerIndex: 0,
        playerId: "viewer",
        hasDrawn: false,
      },
      discardPile: [{ rank: 12, suit: 3 }, ...previous.discardPile],
    });

    expect(inferCardTransfer(previous, current, "viewer")).toEqual({
      actorPlayerId: "other-player",
      card: { rank: 12, suit: 3 },
      faceDown: false,
      source: "player",
      target: "discard",
    });
  });

  it("does not duplicate the current viewer's direct manipulation", () => {
    const previous = game();
    const current = game({
      drawPileCount: 19,
      turn: { ...previous.turn, hasDrawn: true },
      players: previous.players.map((player) =>
        player.playerId === "other-player" ? { ...player, handCount: 10 } : player,
      ),
    });

    expect(inferCardTransfer(previous, current, "other-player")).toBeNull();
  });
});

describe("card transfer motion", () => {
  it("shrinks from pile size to card-icon size when drawing", () => {
    const frames = buildCardTransferKeyframes({
      source: "deck",
      target: "player",
      translateX: 100,
      translateY: 50,
    });

    expect(frames[0]?.transform).toContain("scale(1)");
    expect(frames.at(-1)?.transform).toContain(`scale(${CARD_TRANSFER_PLAYER_SCALE})`);
  });

  it("grows from card-icon size to pile size when discarding", () => {
    const frames = buildCardTransferKeyframes({
      source: "player",
      target: "discard",
      translateX: 100,
      translateY: 50,
    });

    expect(frames[0]?.transform).toContain(`scale(${CARD_TRANSFER_PLAYER_SCALE})`);
    expect(frames.at(-1)?.transform).toContain("scale(1)");
  });
});

describe("completed composition collection", () => {
  it("separates collected cards from the discard placed above them", () => {
    const previous = game({
      turn: { ...game().turn, hasDrawn: true },
      discardPile: [{ rank: 7, suit: 1 }],
    });
    const completedSet = [
      { rank: 9, suit: 0 },
      { rank: 9, suit: 1 },
      { rank: 9, suit: 2 },
      { rank: 9, suit: 3 },
    ];
    const current = game({
      discardPile: [{ rank: 12, suit: 3 }, ...completedSet, ...previous.discardPile],
    });

    expect(inferCompletedCompositionCollection(previous, current)).toEqual({
      actorPlayerId: "other-player",
      collectedCards: completedSet,
      discardCard: { rank: 12, suit: 3 },
      previousTopDiscard: { rank: 7, suit: 1 },
    });
  });

  it.each([
    { before: { rank: 7, suit: 0 }, after: { rank: 7, suit: 0, isJoker: false }, matches: true },
    { before: { isJoker: true }, after: { isJoker: true }, matches: true },
    { before: { rank: 7, suit: 0 }, after: { rank: 7, suit: 1 }, matches: false },
    { before: { rank: 7, suit: 0 }, after: { rank: 8, suit: 0 }, matches: false },
    { before: { rank: 1, suit: 0 }, after: { isJoker: true }, matches: false },
  ])(
    "only animates collections when the previous discard is preserved ($before / $after)",
    ({ before, after, matches }) => {
      const previous = game({ discardPile: [before] });
      const current = game({ discardPile: [{ rank: 12, suit: 3 }, { rank: 1, suit: 0 }, after] });
      expect(inferCompletedCompositionCollection(previous, current) !== null).toBe(matches);
    },
  );

  it("ignores an ordinary one-card discard", () => {
    const previous = game();
    const current = game({
      discardPile: [{ rank: 12, suit: 3 }, ...previous.discardPile],
    });

    expect(inferCompletedCompositionCollection(previous, current)).toBeNull();
  });

  it("lifts before converging on the discard pile", () => {
    const frames = buildCompletedCardCollectionKeyframes(
      { left: 10, top: 20, width: 56, height: 80 },
      { left: 210, top: 120, width: 56, height: 80 },
    );

    expect(frames[1]?.transform).toContain("-16px");
    expect(frames.at(-1)?.transform).toContain("translate3d(200px, 100px, 0)");
  });
});
