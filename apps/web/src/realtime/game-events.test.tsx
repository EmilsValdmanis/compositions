// @vitest-environment jsdom
import { connectHarness, Harness, sockets } from "./test/socket";

const { act, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameWebSocketProvider, useGameWebSocket } = await import("./game-websocket-provider");
const { NotificationsDropdown } = await import("#/components/social/notifications-dropdown");

describe("Game events", () => {
  it("clears social data on a manual disconnect", async () => {
    const socket = await connectHarness();
    await act(async () => socket.open());
    await act(async () => {
      socket.message({
        type: "social_state",
        data: {
          userId: "user-1",
          friends: [{ id: "friend-1", name: "Avery", online: true }],
          incomingFriendRequests: [
            {
              id: "request-1",
              user: { id: "friend-2", name: "Blake", online: true },
              createdAt: new Date().toISOString(),
            },
          ],
          outgoingFriendRequestUserIds: [],
          gameInvites: [
            {
              id: "invite-1",
              user: { id: "friend-3", name: "Casey", online: true },
              roomCode: "ROOM42",
              createdAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 60_000).toISOString(),
            },
          ],
        },
      });
    });

    expect(screen.getByTestId("social-user-id").textContent).toBe("user-1");
    expect(screen.getByTestId("social-notification-count").textContent).toBe("2");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    });

    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("social-user-id").textContent).toBe("");
    expect(screen.getByTestId("social-notification-count").textContent).toBe("0");
  });

  it("clears spectator mode on reconnect, joining a lobby or stopping", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Connect" })));
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());
    const watch = () =>
      act(async () => {
        sockets[0]!.message({
          type: "game_state",
          data: {
            spectating: true,
            room: {
              code: "WATCH1",
              hostPlayerId: "player-1",
              phase: "in_progress",
              players: [],
              spectatorCount: 1,
            },
            game: {
              phase: 1,
              round: 1,
              dealerIndex: 0,
              roundWinnerIndex: -1,
              turn: { number: 1, playerIndex: 0, hasDrawn: false, mustUseDiscardDraw: false },
              hand: [],
              players: [],
              drawPileCount: 80,
              discardPile: [],
              activeCompositions: [],
            },
          },
        });
      });
    await watch();
    const room = screen.getByTestId("room-code");
    expect(room.textContent).toBe("WATCH1");
    await act(async () =>
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "new-session", playerId: "me" },
      }),
    );
    expect(room.textContent).toBe("");
    expect(screen.getByTestId("is-spectating").textContent).toBe("false");

    await watch();
    await act(async () =>
      sockets[0]!.message({
        type: "room_state",
        data: { room: { code: "INVITE", hostPlayerId: "player-2", phase: "lobby", players: [] } },
      }),
    );
    expect(room.textContent).toBe("INVITE");
    expect(screen.getByTestId("is-spectating").textContent).toBe("false");

    await watch();
    expect(screen.getByTestId("is-spectating").textContent).toBe("true");

    await act(async () => sockets[0]!.message({ type: "spectating_ended", data: {} }));
    expect(screen.getByTestId("is-spectating").textContent).toBe("false");
  });

  it("removes expired invitations, including ones received after their expiry", async () => {
    render(
      <GameWebSocketProvider>
        <Harness>
          <NotificationsDropdown />
        </Harness>
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    const now = Date.now();
    const sendInvite = (id: string, expiresAt: number) => {
      sockets[0]!.message({
        type: "social_state",
        data: {
          userId: "user-1",
          friends: [],
          incomingFriendRequests: [],
          outgoingFriendRequestUserIds: [],
          gameInvites: [
            {
              id,
              user: { id: "friend-1", name: "Avery", online: true },
              roomCode: "ROOM42",
              createdAt: new Date(now).toISOString(),
              expiresAt: new Date(expiresAt).toISOString(),
            },
          ],
        },
      });
    };
    const notifications = screen.getByRole("button", { name: "Notifications" });
    vi.useFakeTimers();
    vi.setSystemTime(now);
    await act(async () => sendInvite("invite-1", now + 1_000));
    expect(notifications.textContent).toContain("1");

    await act(async () => vi.advanceTimersByTimeAsync(1_001));
    expect(notifications.textContent).not.toContain("1");

    vi.setSystemTime(now + 3_000);
    await act(async () => sendInvite("invite-2", now + 2_000));
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(notifications.textContent).not.toContain("1");
  });

  it("keeps quick-game results when the final game snapshot broadcast is missed", async () => {
    const socket = await connectHarness();
    await act(async () => socket.open());

    const players = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: true,
        canReconnect: false,
      },
    ];
    const game = {
      gameMode: "quick",
      phase: 1,
      round: 1,
      dealerIndex: 0,
      roundWinnerIndex: 0,
      turn: {
        number: 1,
        playerIndex: 0,
        playerId: "player-1",
        hasDrawn: true,
        mustUseDiscardDraw: false,
      },
      players: [
        {
          playerId: "player-1",
          handCount: 0,
          totalPoints: 0,
          pointsGained: 0,
          hasOpened: true,
        },
      ],
      hand: [],
      drawPileCount: 20,
      discardPile: [],
      activeCompositions: [],
    };

    await act(async () => {
      socket.message({
        type: "game_state",
        data: {
          room: {
            code: "QUICK1",
            phase: "in_progress",
            gameMode: "quick",
            hostPlayerId: "player-1",
            players,
          },
          game,
        },
      });
      socket.message({
        type: "room_state",
        data: {
          room: {
            code: "QUICK1",
            phase: "game_over",
            gameMode: "quick",
            hostPlayerId: "player-1",
            players,
          },
        },
      });
      socket.message({
        type: "room_state",
        data: {
          room: {
            code: "QUICK1",
            phase: "lobby",
            gameMode: "quick",
            hostPlayerId: "player-1",
            players,
          },
        },
      });
    });

    expect(screen.getByTestId("completed-game-phase").textContent).toBe("game_over");
    const lobby = {
      code: "QUICK1",
      phase: "lobby",
      gameMode: "quick",
      hostPlayerId: "player-1",
      players,
    };
    const rematch = {
      gameId: crypto.randomUUID(),
      gameMode: "quick",
      dealerIndex: 0,
      readyPlayerIds: ["player-1"],
    };
    act(() => socket.message({ type: "room_state", data: { room: { ...lobby, rematch } } }));
    expect(screen.getByTestId("completed-game-phase").textContent).toBe("game_over");
    act(() =>
      socket.message({
        type: "room_state",
        data: {
          room: {
            ...lobby,
            pendingDealChoice: { dealerIndex: 0, chooserIndex: 0, chooserPlayerId: "player-1" },
          },
        },
      }),
    );
    expect(screen.getByTestId("completed-game-phase").textContent).toBe("");
  });

  it("localizes error codes while retaining the backend message for developers", async () => {
    const socket = await connectHarness();
    await act(async () => socket.open());

    await act(async () => {
      socket.message({
        type: "error",
        data: { code: "room_full", message: "room is full" },
      });
    });

    expect(screen.getByTestId("last-error").textContent).toBe("The room is full.");
    expect(screen.getByTestId("last-error-code").textContent).toBe("room_full");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss error" }));

    expect(screen.getByTestId("last-error").textContent).toBe("");
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
  });

  it("rejects inherited object property names as message types", async () => {
    const socket = await connectHarness();
    await act(async () => socket.open());

    await act(async () => {
      socket.message({ type: "toString", data: null });
    });

    expect(screen.getByTestId("last-error-code").textContent).toBe("unknown_message_type");
  });

  it("merges compact draft_update events without replacing unchanged room references", async () => {
    const roomRefs: unknown[] = [];
    const seenDrafts: unknown[] = [];

    function Observer() {
      const { state: room } = useGameWebSocket(({ room: current }) => current);
      const { state: drafts } = useGameWebSocket(
        ({ game }) => game?.turnActivity?.draftCompositions ?? [],
      );
      roomRefs.push(room);
      seenDrafts.push(drafts);
      return null;
    }

    render(
      <GameWebSocketProvider>
        <Harness />
        <Observer />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());
    await act(async () => {
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });

    const roomSnapshot = {
      code: "ABCD22",
      phase: "in_progress" as const,
      hostPlayerId: "player-1",
      players: [
        {
          playerId: "player-1",
          name: "Avery",
          connected: true,
          seat: 0,
          isHost: true,
          canReconnect: true,
        },
        {
          playerId: "player-2",
          name: "Blair",
          connected: true,
          seat: 1,
          isHost: false,
          canReconnect: true,
        },
      ],
    };
    const baseGame = {
      phase: 1,
      round: 1,
      dealerIndex: 0,
      roundWinnerIndex: -1,
      turn: {
        number: 2,
        playerIndex: 1,
        playerId: "player-2",
        hasDrawn: true,
        mustUseDiscardDraw: false,
      },
      players: [
        { playerId: "player-1", handCount: 12, totalPoints: 0, pointsGained: 0, hasOpened: false },
        { playerId: "player-2", handCount: 13, totalPoints: 0, pointsGained: 0, hasOpened: false },
      ],
      hand: [{ rank: 4, suit: 0 }],
      drawPileCount: 50,
      discardPile: [],
      activeCompositions: [],
      turnActivity: {
        playerId: "player-2",
        round: 1,
        turnNumber: 2,
        drawSource: "deck" as const,
        baselineCompositions: [],
      },
    };

    await act(async () => {
      sockets[0]!.message({
        type: "game_state",
        data: { room: roomSnapshot, game: baseGame },
      });
    });
    const firstRoomRef = roomRefs.at(-1);

    await act(async () => {
      sockets[0]!.message({
        type: "game_state",
        data: {
          room: structuredClone(roomSnapshot),
          game: { ...baseGame, drawPileCount: 49 },
        },
      });
    });
    expect(roomRefs.at(-1)).toBe(firstRoomRef);

    const draftCompositions = [{ id: "d1", cards: [{ rank: 7, suit: 2 }] }];
    await act(async () => {
      sockets[0]!.message({
        type: "draft_update",
        data: {
          playerId: "player-2",
          round: 1,
          turnNumber: 2,
          draftCompositions,
        },
      });
    });
    expect(seenDrafts.at(-1)).toEqual(draftCompositions);
    expect(roomRefs.at(-1)).toBe(firstRoomRef);

    await act(async () => {
      sockets[0]!.message({
        type: "draft_update",
        data: {
          playerId: "player-2",
          round: 1,
          turnNumber: 99,
          draftCompositions: [],
        },
      });
    });
    expect(seenDrafts.at(-1)).toEqual(draftCompositions);
  });
});
