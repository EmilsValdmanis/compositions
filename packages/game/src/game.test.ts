import { pickups } from "../pickup-fixtures";
import { describe, expect, it } from "bun:test";
import {
  activeSeat,
  canTakeDiscard,
  draftCompositionPointTotal,
  placedPoints,
  reportSnapshot,
  compose,
  forfeit,
  gameStateSchema,
  handPoints,
  joker,
  move,
  newDeck,
  nextRound,
  placement,
  shuffle,
  snapshot,
  specialWin,
  startGame,
  type Card,
  type State,
} from "./index";
import { isFinishedGame } from "@compositions/protocol";
import { planPlay } from "./table";

const c = (rank: number, suit = 0): Card => ({ rank, suit });
const kings = [c(13), c(13, 1), c(13, 2)];
const spare = c(4, 3);
const robo = { dealType: "round_robin", cutSize: 0 } as const;
const empty = { compositions: [], additions: [], reclaims: [] };
function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
function start(size = 2) {
  return startGame(
    "abcdefgh".slice(0, size).split(""),
    "full",
    0,
    robo,
    shuffle(newDeck(), seeded(71)),
  );
}
function turn(hand: Card[], size = 2) {
  const state = start(size);
  state.players[1]!.hand = hand;
  state.turn.hasDrawn = true;
  return state;
}
function discard(game: State, card: Card, cardIndex = 0) {
  return move(game, game.players[game.turn.playerIndex]!.id, {
    type: "discard",
    data: { card, cardIndex },
  });
}

describe("the deal", () => {
  it("deals eight hands with a maximum cut and rejects a ninth player", () => {
    const ids = "abcdefgh".split("");
    const deck = shuffle(newDeck(), seeded(71));
    const game = startGame(ids, "quick", 7, { ...robo, cutSize: 12 }, deck);
    expect(game.players.map((p) => p.hand.length)).toEqual(Array(8).fill(12));
    expect(game.turn.playerIndex).toBe(0);
    expect(game.discardPile).toEqual([deck[0]!]);
    expect(game.drawPile).toEqual(deck.slice(1, 12));
    expect(reportSnapshot(game).maxPlayers).toBe(8);
    expect(() => startGame(ids, "quick", 7, { ...robo, cutSize: 13 })).toThrow("invalid_cut_size");
    expect(() => startGame([...ids, "i"], "quick", 0, robo)).toThrow("room_full");
  });
  it("deals clockwise after the dealer and puts the cut packet below the remaining stack", () => {
    const deck = shuffle(newDeck(), seeded(171));
    const game = startGame(["a", "b", "c"], "full", 1, { ...robo, cutSize: 8 }, deck);
    expect(game.players[2]!.hand).toEqual(Array.from({ length: 12 }, (_, i) => deck[8 + 3 * i]!));
    expect(game.players[0]!.hand[0]).toEqual(deck[9]);
    expect(game.turn.playerIndex).toBe(2);
    expect(game.discardPile[0]).toEqual(deck[44]);
    expect(game.drawPile).toEqual([...deck.slice(45), ...deck.slice(0, 8)]);
    expect(game.drawPile).toHaveLength(71);
  });
  it("respects the tapped block order and maximum cut", () => {
    const deck = shuffle(newDeck(), seeded(1));
    const game = startGame(
      ["a", "b", "c"],
      "quick",
      0,
      { dealType: "tap", order: [2, 1, 0], cutSize: 72 },
      deck,
    );
    expect(game.players[2]!.hand).toEqual(deck.slice(72, 84));
    expect(game.players[0]!.hand).toEqual(deck.slice(96));
    expect(game.discardPile[0]).toEqual(deck[0]);
    expect(game.turn.playerIndex).toBe(1);
  });
  it.each([[1], [0, 0], [1, 2], []])(
    "rejects a tapped order that is not a permutation %j",
    (...order: number[]) => {
      expect(() =>
        startGame(["a", "b"], "full", 0, { dealType: "tap", order, cutSize: 0 }),
      ).toThrow("invalid_dealing_order");
    },
  );
  it("rejects invalid cut sizes and dealers", () => {
    expect(() => startGame(["a", "b"], "full", 0, { ...robo, cutSize: 85 })).toThrow(
      "invalid_cut_size",
    );
    expect(() => startGame(["a", "b"], "full", 2, robo)).toThrow("invalid_dealing_order");
    expect(() => startGame(["a"], "full", 0, robo)).toThrow("not_enough_players");
    expect(() => activeSeat([], 0)).toThrow("not_enough_players");
    expect(() => startGame(["a", "a"], "full", 0, robo)).toThrow("already_in_room");
    expect(() => startGame(["a", "b"], "full", 0, { dealType: "tap", order: [0, 1] })).toThrow(
      "cut_size_required",
    );
  });
  it("recognizes a winning deal before the first turn", () => {
    const game = startGame(
      ["a", "b"],
      "quick",
      0,
      { dealType: "tap", order: [1, 0], cutSize: 0 },
      newDeck(),
    );
    expect(game.phase).toBe(3);
    expect(game.roundWinnerIndex).toBe(1);
    expect(game.players[1]!.statistics.sameSuitWins).toBe(1);
  });
});

describe("compositions and the opening", () => {
  it("rejects duplicate suits, repeated run ranks, mixed suits and gaps", () => {
    for (const cards of [
      [c(6), c(6), joker],
      [c(1), c(2), c(3, 3)],
      [c(1), c(4), joker],
      [c(13), c(1), c(2)],
      [c(2), c(3), c(3), c(4)],
    ])
      expect(compose(cards)).toBeNull();
  });
  it("normalizes the two aces, orders runs and respects the chosen joker position", () => {
    const all = [...newDeck().slice(0, 13), c(1)];
    expect(compose(all.toReversed())).toEqual({
      cards: all,
      complete: true,
      points: 95,
      type: "run",
    });
    expect(compose([c(7), joker, c(5)])?.jokerRepresentations).toEqual({ 1: [c(6)] });
    expect(compose([joker, c(5), c(6)])?.jokerRepresentations).toEqual({ 0: [c(4)] });
    expect(compose([c(5), c(6), joker])?.jokerRepresentations).toEqual({ 2: [c(7)] });
    expect(compose([joker, joker, joker], "run")?.points).toBe(15);
    expect(compose([c(5), joker, c(6)], "run", true)).toBeNull();
    expect(
      compose([c(7), c(9), c(6), joker, c(5), joker, joker], "run")?.jokerRepresentations,
    ).toBeUndefined();
  });
  it("retains the joker options and reports the original run", () => {
    expect(compose([joker, joker, joker])?.jokerRepresentations?.[1]).toHaveLength(52);
    const low = compose([joker, joker, c(3), c(4)], "run")!;
    expect(placedPoints(compose(low.cards.with(0, c(1)))!, low.cards)).toBe(1);
    expect(reportSnapshot({ ...start(), activeCompositions: [low] }).activeCompositions).toEqual([
      { variant: "run", cards: low.cards },
    ]);
  });
  it("scores the selected end of a run and counts only newly placed cards toward forty", () => {
    const low = [joker, c(5), c(6)];
    const high = [c(5), c(6), joker];
    const eights = [c(8), c(8, 1), c(8, 2)];
    const hand = [...eights, ...low, spare];
    const play = (cards: Card[]) =>
      planPlay(hand, [], false, { ...empty, compositions: [{ cards }, { cards: eights }] });
    expect(draftCompositionPointTotal(low)).toBe(15);
    expect(() => play(low)).toThrow("initial_points");
    expect(play(high).hand).toEqual([spare]);
    expect(canTakeDiscard(hand.slice(1), hand[0], [], false)).toBe(true);

    const descending = [c(6), c(5), c(4), joker];
    expect(draftCompositionPointTotal(descending)).toBe(18);
    expect(draftCompositionPointTotal([joker, c(6), c(5), c(4)])).toBe(22);

    // The second joker is worth seven or eight depending on the first one's position.
    const thirtyTwo = [2, 6].flatMap((rank) => [0, 1, 2, 3].map((s) => c(rank, s)));
    const opening = [...thirtyTwo, c(12, 1)];
    expect(canTakeDiscard(opening, joker, [compose(low)!], false)).toBe(false);
    expect(canTakeDiscard(opening, joker, [compose(high)!], false)).toBe(true);

    // Extending A..Q with a king is worth ten, even if the old ace can move high.
    const throughQueen = compose(newDeck().slice(0, 12))!;
    expect(canTakeDiscard([...eights, spare], c(13), [throughQueen], false)).toBe(false);

    const own = [c(8, 1), c(9, 1), c(10, 1), c(11, 1)];
    for (const run of [low, high]) {
      const table = [compose(run)!];
      const draw = c(3);
      expect(canTakeDiscard([...own, spare], draw, table, false)).toBe(true);
      const result = planPlay(
        [...own, spare, draw],
        table,
        false,
        {
          ...empty,
          compositions: [{ cards: own }],
          additions: [{ compositionIndex: 0, insertIndex: 0, cards: [draw] }],
        },
        draw,
      );
      expect(result.hand).toEqual([spare]);
    }
  });
  it("only offers a pickup if the opening works at the edges the player can use", () => {
    const run = compose([joker, c(2), c(3), c(4), c(5), c(6)])!;
    const pairs = [c(2, 1), c(3, 2), c(4, 3), c(12, 1)];
    const hand = [c(8, 1), c(8, 2), c(8, 3), joker, ...pairs, ...pairs];
    expect(canTakeDiscard(hand, c(7), [run], false)).toBe(false);
  });
  it("allows a discard that narrows and replaces a set joker during the opening", () => {
    const table = [compose([c(10), c(10, 1), joker])!];
    const eights = [c(8), c(8, 1), c(8, 2)];
    const hand = [...eights, c(10, 2)];
    const top = c(10, 3);
    expect(canTakeDiscard(hand, top, table, false)).toBe(true);
    expect(canTakeDiscard(eights, top, table, false)).toBe(false);
    expect(
      planPlay(
        [...hand, top],
        table,
        false,
        {
          compositions: [{ cards: eights }],
          additions: [{ compositionIndex: 0, cards: [c(10, 2)] }],
          reclaims: [{ compositionIndex: 0, jokerIndex: 2, replacementCard: top }],
        },
        top,
      ).hand,
    ).toEqual([joker]);
    expect(canTakeDiscard([spare], c(6), [compose([c(5), joker, c(7)])!], false)).toBe(false);
  });
  it("resolves a set only after the remaining suit is fixed, even with an insertion before the joker", () => {
    const group = compose([c(1), c(1, 1), joker])!;
    expect(group.jokerRepresentations?.[2]).toEqual([c(1, 2), c(1, 3)]);
    const reclaims = [{ compositionIndex: 0, jokerIndex: 2, replacementCard: c(1, 3) }];
    const hand = [c(1, 2), c(1, 3), spare];
    expect(() => planPlay(hand, [group], true, { ...empty, reclaims })).toThrow(
      "invalid_composition",
    );
    const result = planPlay(hand, [group], true, {
      ...empty,
      reclaims,
      additions: [{ compositionIndex: 0, insertIndex: 0, cards: [c(1, 2)] }],
    });
    expect(result.hand).toEqual([spare, joker]);
    expect(result.table[0]!.complete).toBe(true);
    expect(group.cards[2]).toEqual(joker);
  });
  it("counts exactly forty with a hand set and a replacement, but cannot open on a borrowed joker alone", () => {
    const table = [compose([c(9), joker, c(11)])!];
    const reclaims = [{ compositionIndex: 0, jokerIndex: 1, replacementCard: c(10) }];
    const hand = [...kings, c(10), spare];
    const result = planPlay(hand, table, false, {
      ...empty,
      compositions: [{ cards: kings }],
      reclaims,
    });
    expect(result.hand).toEqual([spare, joker]);
    expect(() =>
      planPlay(hand, table, false, {
        ...empty,
        compositions: [{ cards: [...kings, joker] }],
        reclaims,
      }),
    ).toThrow("initial_own_composition");
    expect(() =>
      planPlay(hand, table, false, { ...empty, compositions: [{ cards: kings }] }),
    ).toThrow("initial_points");
    expect(() => planPlay(hand, table, false, { ...empty, reclaims })).toThrow(
      "initial_own_composition",
    );
  });
  it("allows using a reclaimed joker again on the same table group", () => {
    const group = compose([c(3), joker, c(5)])!;
    const result = planPlay([c(4), spare], [group], true, {
      ...empty,
      reclaims: [{ compositionIndex: 0, jokerIndex: 1, replacementCard: c(4) }],
      additions: [{ compositionIndex: 0, insertIndex: 0, cards: [joker] }],
    });
    expect(result.table[0]?.cards).toEqual([joker, c(3), c(4), c(5)]);
    expect(result.table[0]?.jokerRepresentations).toEqual({ 0: [c(2)] });
    expect(result.hand).toEqual([spare]);
  });
  it("does not spend a physical card twice, or play the final discard", () => {
    const play = { ...empty, compositions: [{ cards: kings }] };
    expect(() => planPlay(kings, [], true, play)).toThrow("keep_final_discard");
    expect(() =>
      planPlay([...kings, spare], [], true, {
        ...play,
        compositions: [...play.compositions, ...play.compositions],
      }),
    ).toThrow("cards_not_in_hand");
    expect(
      planPlay([...kings, ...kings, spare], [], true, {
        ...play,
        compositions: [...play.compositions, ...play.compositions],
      }).hand,
    ).toEqual([spare]);
  });
});

describe("draw, play, discard", () => {
  for (const [name, hand, discard, table, opened, allowed] of pickups) {
    it("checks the pickup for " + name, () => {
      expect(canTakeDiscard([...hand], discard, [...table], opened)).toBe(allowed);
    });
  }
  it("enforces turns, draw order and the actual discard pickup on every submit", () => {
    const state = start();
    state.players[1]!.hand = [...kings, spare, c(9)];
    state.players[1]!.hasOpened = true;
    state.discardPile = [c(13, 3)];
    const draw = { type: "draw", data: { source: "discard" } } as const;
    expect(() => move(state, "a", draw)).toThrow("not_your_turn");
    expect(() => move({ ...state, discardPile: [c(2, 2)] }, "b", draw)).toThrow(
      "cannot_take_discard",
    );
    expect(() => discard(state, spare)).toThrow("not_drawn");
    const next = move(state, "b", draw);
    expect(isFinishedGame(snapshot(next))).toBe(false);
    expect(() =>
      move({ ...state, drawPile: [], discardPile: [] }, "b", {
        type: "draw",
        data: { source: "deck" },
      }),
    ).toThrow("invalid_card");
    expect(() => move(next, "b", draw)).toThrow("already_drew");
    expect(() => discard(next, spare)).toThrow("use_drawn_discard");
    expect(() =>
      move(next, "b", { type: "play", data: { ...empty, compositions: [{ cards: kings }] } }),
    ).toThrow("use_drawn_discard");
    const played = move(next, "b", {
      type: "play",
      data: { ...empty, compositions: [{ cards: [...kings, c(13, 3)] }] },
    });
    expect(played.turn.mustUseDiscardDraw).toBe(false);
    expect(played.activeCompositions).toHaveLength(1);
    expect(discard(played, spare).discardPile).toEqual([spare, ...kings, c(13, 3)]);
  });
  it("requires a legal play that keeps a discard and includes an original group when opening", () => {
    const run = compose([c(7), c(8), c(9)])!;
    expect(canTakeDiscard([...kings, spare], c(10), [run], false)).toBe(true);
    expect(canTakeDiscard(kings, c(10), [run], false)).toBe(false);
    expect(canTakeDiscard([spare], c(10), [run], false)).toBe(false);
    expect(canTakeDiscard([spare], c(10), [run], true)).toBe(true);
    const allWild = compose([joker, joker, joker])!;
    expect(canTakeDiscard([spare], c(13), [allWild], true)).toBe(true);
    expect(canTakeDiscard([], c(13), [allWild], true)).toBe(false);
    expect(canTakeDiscard([c(1), c(2), spare], c(3), [], false)).toBe(false);
    expect(canTakeDiscard([c(1), c(2), spare], c(3), [], true)).toBe(true);
    expect(canTakeDiscard([c(1), c(2)], c(3), [], true)).toBe(false);
    expect(canTakeDiscard([c(1)], undefined, [], true)).toBe(false);
    expect(canTakeDiscard([c(10), spare], c(12), [compose([c(5), joker, c(7)])!], true)).toBe(
      false,
    );
    expect(canTakeDiscard([c(6), c(10), spare], c(12), [compose([c(5), joker, c(7)])!], true)).toBe(
      true,
    );
    expect(canTakeDiscard([spare], c(6), [compose([c(5), joker, c(7)])!], true)).toBe(true);
  });
  it("uses the card value when an index is stale and rolls back an invalid combined play", () => {
    const group = [...kings, c(13, 3)];
    const game = turn([...group, spare, c(9)]);
    const original = structuredClone(game);
    const data = { ...empty, compositions: [{ cards: group }], card: group[0]!, cardIndex: 4 };
    expect(() => move(game, "b", { type: "play_and_discard", data })).toThrow("cards_not_in_hand");
    expect(game).toEqual(original);
    const next = move(game, "b", { type: "play_and_discard", data: { ...data, card: spare } });
    expect(next.players[1]?.hand).toEqual([c(9)]);
    expect(next.activeCompositions).toHaveLength(0);
    expect(next.discardPile.slice(0, 5)).toEqual([spare, ...group]);
    expect(next.players[1]!.statistics).toMatchObject({
      cardsPlayed: 4,
      setsCompleted: 1,
      setsCreated: 1,
      roundsOpened: 1,
      fastestOpeningTurn: 1,
    });
  });
  it("flips the pile but keeps the new top discard available", () => {
    const game = turn([c(1), c(2)]);
    game.discardPile = [c(3), c(4), c(5)];
    game.drawPile = [];
    const next = discard(game, c(1));
    expect(next.drawPile).toEqual([c(5), c(4), c(3)]);
    expect(next.discardPile).toEqual([c(1)]);
    expect(
      move(next, "a", { type: "draw", data: { source: "deck" } }).players[0]?.hand.at(-1),
    ).toEqual(c(5));
  });
});

describe("finishing rounds", () => {
  it("counts a lone ace as one, faces as ten, jokers as twenty", () => {
    expect(handPoints([c(1)])).toBe(1);
    expect(handPoints([c(1), c(11), c(12), c(13), joker, c(5)])).toBe(65);
    const pairs = [c(1), c(2), c(3), c(4), c(5, 2)];
    expect(specialWin([...pairs, ...pairs, c(9), joker])).toBe("sixPairsWins");
    expect(specialWin([...pairs, ...pairs, c(9), c(10)])).toBeNull();
    expect(specialWin([...newDeck().slice(0, 11), joker])).toBe("sameSuitWins");
  });
  it("resets scores above 100 to the highest remaining score, rotates, and tracks streaks", () => {
    const game = turn([spare], 3);
    game.players[0]!.totalPoints = 99;
    game.players[0]!.hand = [joker];
    game.players[2]!.totalPoints = 99;
    game.players[2]!.hand = [c(1)];
    const result = discard(game, spare);
    expect(result.phase).toBe(2);
    expect(result.players[0]).toMatchObject({
      pointsGained: 20,
      unadjustedTotalPoints: 119,
      totalPoints: 100,
    });
    expect(result.players[1]!.statistics).toMatchObject({
      pointsInflicted: 21,
      roundsWon: 1,
      startingRoundWinStreak: 1,
    });
    const next = nextRound(result, robo, shuffle(newDeck(), seeded(651)));
    expect(next.round).toBe(2);
    expect(next.dealerIndex).toBe(1);
    expect(next.turn.playerIndex).toBe(2);
    next.turn.hasDrawn = true;
    next.players[2]!.hand = [spare];
    next.players[1]!.totalPoints = 100;
    const final = discard(next, spare);
    expect(final.phase).toBe(3);
    expect(final.roundWinnerIndex).toBe(2);
    expect(final.players[1]!.statistics.currentRoundWinStreak).toBe(0);
    expect(() => nextRound(final, robo)).toThrow("cannot_start_next_round");
  });
  it("ranks ties, skips forfeits and shuffles their hands back into play", () => {
    let game = forfeit(start(4), "b");
    expect(game.turn.playerIndex).toBe(2);
    expect(game.drawPile).toHaveLength(71);
    expect(game.players[1]!.hand).toEqual([]);
    expect(() => forfeit(game, "b")).toThrow("already_forfeited");
    game = forfeit(forfeit(game, "a"), "d");
    expect(game.players.map((p) => placement(game, p))).toEqual([3, 4, 1, 2]);
    const quick = turn([spare], 4);
    quick.gameMode = "quick";
    quick.players[0]!.hand = quick.players[2]!.hand = [c(2)];
    quick.players[3]!.hand = [joker];
    const final = discard(quick, spare);
    expect(final.players.map((p) => placement(final, p))).toEqual([2, 1, 2, 4]);
  });
  it("never exposes other hands or a spectator hand during a round and restores a validated state", () => {
    const game = turn([spare]);
    const publicView = snapshot(game);
    expect(publicView.hand).toEqual([]);
    expect(publicView.players.some((p) => p.hand)).toBe(false);
    expect(snapshot(game, "b").hand).toEqual([spare]);
    const restored = gameStateSchema.parse(JSON.parse(JSON.stringify(game)));
    expect(restored).toEqual(game);
    expect(snapshot(discard(restored, spare)).players[0]?.hand).toEqual(game.players[0]?.hand);
    expect(
      gameStateSchema.safeParse({ ...game, turn: { ...game.turn, playerIndex: 2 } }).success,
    ).toBe(false);
  });
  it("conserves all 108 cards over repeated draw pile recycling", () => {
    for (let n = 2; n <= 8; n++) {
      let game = start(n);
      const random = seeded(n);
      for (let i = 0; i < 220 && game.phase === 1; i++) {
        const player = game.players[game.turn.playerIndex]!;
        game = move(game, player.id, { type: "draw", data: { source: "deck" } });
        const index = Math.floor(random() * 13);
        game = discard(game, game.players[game.turn.playerIndex]!.hand[index]!, index);
      }
      const cards = [...game.drawPile, ...game.discardPile, ...game.players.flatMap((p) => p.hand)];
      const ids = (items: Card[]) =>
        items.map((c) => (c.isJoker ? 0 : c.suit * 13 + c.rank)).sort((a, b) => a - b);
      expect(ids(cards)).toEqual(ids(newDeck()));
    }
  });
});
