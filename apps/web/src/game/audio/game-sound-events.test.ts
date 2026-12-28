import { describe, expect, it } from "bun:test";
import { type GameSnapshot, type RoomSnapshot } from "@compositions/protocol";
import { type LobbyState } from "#/realtime/game-lobby-state";
import { gameSoundsForStateChange } from "./game-sound-events";

function makeGame(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    phase: 1,
    round: 1,
    dealerIndex: 0,
    roundWinnerIndex: -1,
    turn: {
      number: 1,
      playerIndex: 0,
      playerId: "player-1",
      hasDrawn: false,
      mustUseDiscardDraw: false,
    },
    players: [],
    hand: [],
    drawPileCount: 50,
    discardPile: [],
    activeCompositions: [],
    ...overrides,
  };
}

function makeRoom(overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: "ROOM",
    phase: "in_progress",
    hostPlayerId: "player-1",
    players: [
      {
        playerId: "player-1",
        name: "One",
        connected: true,
        seat: 0,
        isHost: true,
        canReconnect: true,
      },
    ],
    ...overrides,
  };
}

function makeState(overrides: Partial<LobbyState> = {}): LobbyState {
  return {
    connectionStatus: "connected",
    sessionId: "session-1",
    playerId: "player-1",
    room: makeRoom(),
    game: makeGame(),
    lastError: null,
    lastErrorCode: null,
    lastErrorId: 0,
    completedGame: null,
    isSpectating: false,
    social: {
      userId: "",
      friends: [],
      incomingFriendRequests: [],
      outgoingFriendRequestUserIds: [],
      gameInvites: [],
    },
    ...overrides,
  };
}

describe("gameSoundsForStateChange", () => {
  it("signals a new vote once and gives the deal chooser a personal cue on unanimity", () => {
    const rematch = {
      gameId: crypto.randomUUID(),
      gameMode: "full" as const,
      dealerIndex: 1,
      readyPlayerIds: [],
    };
    const host = makeRoom().players[0]!;
    const lobby = makeRoom({
      phase: "lobby",
      players: [host, { ...host, playerId: "player-2", seat: 1, name: "Two", isHost: false }],
    });
    const start = makeState({ game: null, room: lobby });
    const offered = { ...start, room: { ...lobby, rematch } };
    const ready = {
      ...start,
      room: { ...lobby, rematch: { ...rematch, readyPlayerIds: [host.playerId] } },
    };
    const deal = { dealerIndex: 1, chooserIndex: 0, chooserPlayerId: "player-1" };
    const pending = {
      ...start,
      room: { ...lobby, pendingDealChoice: { ...deal, fromVote: true } },
    };
    // The final snapshot and the automatic return to the lobby can arrive together.
    for (const phase of ["in_progress", "game_over"] as const) {
      expect(gameSoundsForStateChange(makeState({ room: { ...lobby, phase } }), offered)).toEqual(
        [],
      );
    }
    expect(gameSoundsForStateChange(start, offered)).toEqual(["vote"]);
    expect(gameSoundsForStateChange(offered, ready)).toEqual(["vote"]);
    expect(gameSoundsForStateChange(offered, offered)).toEqual([]);
    expect(gameSoundsForStateChange(ready, pending)).toEqual(["deal-choice"]);
    const other = { ...start, playerId: "player-2", room: { ...lobby, pendingDealChoice: deal } };
    expect(gameSoundsForStateChange(ready, other)).toEqual([]);
    expect(gameSoundsForStateChange(ready, { ...pending, playerId: "player-2" })).toEqual(["vote"]);
    expect(gameSoundsForStateChange(pending, pending)).toEqual([]);
    const proposal = makeState({
      room: makeRoom({
        endProposal: {
          id: "proposal",
          kind: "mutual_end",
          proposerPlayerId: "player-1",
          agreedPlayerIds: ["player-1"],
          eligiblePlayerIds: ["player-1", "player-2"],
          expiresAt: "",
        },
      }),
    });
    expect(gameSoundsForStateChange(makeState(), proposal)).toEqual(["vote"]);
  });

  it("distinguishes a completed set and a deck refill from a plain discard", () => {
    const previous = makeGame({
      drawPileCount: 0,
      discardPile: [{ rank: 2, suit: 1 }],
      turn: { ...makeGame().turn, hasDrawn: true },
    });
    const card = { rank: 8, suit: 0 };
    const next = makeGame({
      drawPileCount: 1,
      discardPile: [card],
      turn: { ...previous.turn, number: 2, hasDrawn: false },
    });
    const sounds = (game: GameSnapshot) =>
      gameSoundsForStateChange(makeState({ game: previous }), makeState({ game }));
    expect(sounds(next)).toContain("deck-recycle");
    expect(sounds(next)).not.toContain("composition-sweep");
    expect(sounds({ ...next, drawPileCount: 5 })).toContain("composition-sweep");
    expect(
      sounds({
        ...next,
        discardPile: [
          card,
          ...[0, 1, 2, 3].map((suit) => ({ rank: 4, suit })),
          ...previous.discardPile,
        ],
      }),
    ).toContain("composition-sweep");
  });

  it("announces lobby membership changes to the room", () => {
    const previous = makeState();
    const joinedPlayer = {
      playerId: "player-2",
      name: "Two",
      connected: true,
      seat: 1,
      isHost: false,
      canReconnect: true,
    };
    const joined = makeState({
      room: makeRoom({ players: [...previous.room!.players, joinedPlayer] }),
    });

    expect(gameSoundsForStateChange(previous, joined)).toContain("player-joined");
    expect(gameSoundsForStateChange(joined, previous)).toContain("player-left");
  });

  it("plays shared draw and discard cues and only alerts the active player", () => {
    const previous = makeState();
    const drawn = makeState({
      game: makeGame({ turn: { ...previous.game!.turn, hasDrawn: true } }),
    });
    const nextTurn = makeState({
      game: makeGame({
        turn: {
          ...previous.game!.turn,
          number: 2,
          hasDrawn: false,
          playerId: "player-1",
        },
      }),
    });

    expect(gameSoundsForStateChange(previous, drawn)).toEqual(["card-draw"]);
    expect(gameSoundsForStateChange(drawn, nextTurn)).toEqual(["card-discard", "turn-start"]);
    expect(
      gameSoundsForStateChange(drawn, {
        ...nextTurn,
        playerId: "player-2",
      }),
    ).toEqual(["card-discard"]);
  });

  it("chimes once when a discard leaves one card and still announces the next turn", () => {
    const player = {
      playerId: "player-2",
      handCount: 2,
      totalPoints: 0,
      pointsGained: 0,
      hasOpened: true,
    };
    const previous = makeState({
      game: makeGame({
        players: [player],
        turn: { ...makeGame().turn, playerId: player.playerId, hasDrawn: true },
      }),
    });
    const current = makeState({
      game: makeGame({
        players: [{ ...player, handCount: 1 }],
        turn: { ...makeGame().turn, number: 2, playerIndex: 1 },
      }),
    });
    expect(gameSoundsForStateChange(previous, current)).toEqual(["last-card", "turn-start"]);
    expect(gameSoundsForStateChange(current, current)).toEqual([]);
    expect(
      gameSoundsForStateChange(previous, { ...current, room: makeRoom({ phase: "game_over" }) }),
    ).not.toContain("last-card");
  });

  it("distinguishes committed compositions and joker reclaims", () => {
    const previous = makeState();
    const composition = {
      type: "set" as const,
      cards: [{ rank: 7, suit: 0 }],
      points: 7,
      complete: true,
    };
    const created = makeState({
      game: makeGame({
        activeCompositions: [composition],
        turnActivity: {
          playerId: "player-1",
          round: 1,
          turnNumber: 1,
          compositionActivities: [{ tableIndex: 0, kind: "new_composition" }],
        },
      }),
    });
    const reclaimed = makeState({
      game: makeGame({
        activeCompositions: [composition],
        turnActivity: {
          playerId: "player-1",
          round: 1,
          turnNumber: 1,
          compositionActivities: [
            {
              tableIndex: 0,
              cardActivities: {
                0: { kind: "joker_reclaim", playerId: "player-1" },
              },
            },
          ],
        },
      }),
    });

    expect(gameSoundsForStateChange(previous, created)).toContain("composition-create");
    expect(gameSoundsForStateChange(created, reclaimed)).toContain("joker-reclaim");
  });

  it("leaves win timing to the results screen and only announces subsequent votes", () => {
    const previous = makeState();
    const nextRound = { gameId: crypto.randomUUID(), round: 1, readyPlayerIds: [] };
    const results = makeState({ room: makeRoom({ phase: "round_over", nextRound }) });
    expect(gameSoundsForStateChange(previous, results)).toEqual([]);
    expect(
      gameSoundsForStateChange(previous, makeState({ room: makeRoom({ phase: "game_over" }) })),
    ).toEqual([]);
    expect(
      gameSoundsForStateChange(
        results,
        makeState({
          room: makeRoom({
            phase: "round_over",
            nextRound: { ...nextRound, readyPlayerIds: ["player-1"] },
          }),
        }),
      ),
    ).toEqual(["vote"]);
  });

  it("plays the invalid-action cue for a new error", () => {
    const previous = makeState();
    expect(
      gameSoundsForStateChange(previous, {
        ...previous,
        lastError: "not your turn",
        lastErrorId: 1,
      }),
    ).toContain("invalid-action");
  });
});
