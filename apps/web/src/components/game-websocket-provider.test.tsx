// @vitest-environment jsdom
import { StrictMode, type ReactNode } from "react";

const { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } =
  await import("@testing-library/react");
const { afterEach, beforeEach, describe, expect, it, vi } = await import("bun:test");

await vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useRouteContext: () => ({ session: { user: { id: "player" } } }) }),
  useNavigate: () => vi.fn(),
}));

const { GameWebSocketProvider, useGameWebSocket, useGameCommands } =
  await import("#/components/game-websocket-provider");
const { NotificationsDropdown } = await import("#/components/social/notifications-dropdown");
const { AutoConnectWebSocket } = await import("#/components/routes/auto-connect-websocket");

const sockets: FakeWebSocket[] = [];

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;

  readonly url: string;
  readyState = FakeWebSocket.CONNECTING;
  sent: string[] = [];
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    sockets.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.(new Event("open"));
  }

  message(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }

  error() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onerror?.(new Event("error"));
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({} as CloseEvent);
  }
}

function Harness({ children }: { children?: ReactNode }) {
  const {
    state,
    connect,
    disconnect,
    dismissError,
    discardCard,
    playTableAndDiscard,
    updateTurnDrafts,
  } = useGameWebSocket();

  return (
    <div>
      <p data-testid="session-id">{state.sessionId}</p>
      <p data-testid="connection-status">{state.connectionStatus}</p>
      <p data-testid="last-error">{state.lastError}</p>
      <p data-testid="last-error-id">{state.lastErrorId}</p>
      <p data-testid="last-error-code">{state.lastErrorCode}</p>
      <p data-testid="completed-game-phase">{state.completedGame?.room.phase}</p>
      <p data-testid="room-code">{state.room?.code}</p>
      <p data-testid="is-spectating">{String(state.isSpectating)}</p>
      <p data-testid="social-user-id">{state.social.userId}</p>
      <p data-testid="social-notification-count">
        {state.social.incomingFriendRequests.length + state.social.gameInvites.length}
      </p>
      <button type="button" onClick={connect}>
        Connect
      </button>
      <button type="button" onClick={disconnect}>
        Disconnect
      </button>
      <button type="button" onClick={dismissError}>
        Dismiss error
      </button>
      <button
        type="button"
        onClick={() => void discardCard(4, { rank: 12, suit: 2 }).catch(() => undefined)}
      >
        Discard test card
      </button>
      <button type="button" onClick={() => updateTurnDrafts({ compositions: [] })}>
        Sync drafts
      </button>
      <button
        type="button"
        onClick={() =>
          void playTableAndDiscard({ compositions: [], additions: [], reclaims: [] }, 1, {
            isJoker: true,
          }).catch(() => undefined)
        }
      >
        Play and discard test card
      </button>
      {children}
    </div>
  );
}

function connectEnvelope(socket: FakeWebSocket) {
  return JSON.parse(socket.sent[0] ?? "{}") as {
    type?: string;
    data?: { sessionId?: string };
  };
}

describe("GameWebSocketProvider", () => {
  beforeEach(() => {
    cleanup();
    sockets.splice(0);
    process.env.VITE_GAME_SERVER_URL = "ws://localhost:8080";
    Object.defineProperty(globalThis, "WebSocket", {
      value: FakeWebSocket,
      configurable: true,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("waits for the issuing player's acknowledgement of a rematch", async () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    act(() => result.current.connect());
    const socket = sockets[0]!;
    act(() => {
      socket.open();
      socket.message({ type: "connected", data: { sessionId: "session", playerId: "player-a" } });
    });
    const gameId = crypto.randomUUID();
    let promise!: ReturnType<typeof result.current.setRematch>;
    act(() => {
      promise = result.current.setRematch(gameId, true);
    });
    const frame = JSON.parse(socket.sent.at(-1)!);
    expect(frame).toMatchObject({ type: "set_rematch", data: { gameId, ready: true } });
    expect(frame.requestId).toBeTruthy();
    act(() => {
      for (const playerId of ["player-b", "player-a"])
        socket.message({
          type: "action_result",
          data: { action: "set_rematch", ok: true, requestId: frame.requestId, playerId },
        });
    });
    expect((await promise).playerId).toBe("player-a");
  });

  it("sends a single draw across both piles until the server responds", () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    act(() => result.current.connect());
    const socket = sockets[0]!;
    const drawSources = () => socket.sent.slice(1).map((frame) => JSON.parse(frame).data.source);
    act(() => {
      socket.open();
      socket.message({ type: "connected", data: { sessionId: "session", playerId: "me" } });
      result.current.drawFromDiscard();
      result.current.drawFromDiscard();
      socket.message({ type: "error", data: { action: "send_emote", code: "unknown_emote" } });
      result.current.drawFromDeck();
    });
    expect(drawSources()).toEqual(["discard"]);
    act(() => {
      socket.message({ type: "error", data: { action: "draw", code: "cannot_draw_discard" } });
      result.current.drawFromDeck();
      socket.message({
        type: "action_result",
        data: { action: "draw", playerId: "them", ok: true },
      });
      result.current.drawFromDiscard();
    });
    expect(drawSources()).toEqual(["discard", "deck"]);
    act(() => {
      socket.message({ type: "action_result", data: { action: "draw", playerId: "me", ok: true } });
      result.current.drawFromDiscard();
    });
    expect(drawSources()).toEqual(["discard", "deck", "discard"]);
  });

  it("opens only one socket when React replays the connection effects", async () => {
    const view = render(
      <StrictMode>
        <GameWebSocketProvider>
          <AutoConnectWebSocket />
        </GameWebSocketProvider>
      </StrictMode>,
    );
    await waitFor(() => expect(sockets).toHaveLength(1));
    expect(sockets[0]!.readyState).toBe(FakeWebSocket.CONNECTING);
    view.unmount();
    expect(sockets[0]!.readyState).toBe(FakeWebSocket.CLOSED);
  });

  it("restores a cached page using its session without submitting a move twice", async () => {
    let commands!: ReturnType<typeof useGameCommands>;
    function Actions() {
      commands = useGameCommands();
      return null;
    }
    const view = render(
      <GameWebSocketProvider>
        <AutoConnectWebSocket />
        <Actions />
      </GameWebSocketProvider>,
    );
    await waitFor(() => expect(sockets).toHaveLength(1));
    const first = sockets[0]!;
    act(() => {
      first.open();
      first.message({
        type: "connected",
        data: { sessionId: "cached-seat", playerId: "player-a" },
      });
      commands.drawFromDeck();
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    });
    expect(first.sent).toHaveLength(2);
    expect(first.readyState).toBe(FakeWebSocket.CLOSED);
    const resume = () =>
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    act(() => {
      resume();
      resume();
    });
    expect(sockets).toHaveLength(2);
    const second = sockets[1]!;
    act(() => second.open());
    expect(second.sent.map((frame) => JSON.parse(frame))).toEqual([
      { type: "connect", data: { sessionId: "cached-seat" } },
    ]);
    view.unmount();
    resume();
    expect(sockets).toHaveLength(2);
  });

  it("ignores revocation while signing out and can resume the session if logout fails", () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    act(() => result.current.connect());
    const socket = sockets[0]!;
    act(() => {
      socket.open();
      socket.message({ type: "connected", data: { sessionId: "session", playerId: "player" } });
      result.current.stop();
      socket.onclose?.({ code: 1008, reason: "auth_required" } as CloseEvent);
    });
    expect(socket.readyState).toBe(FakeWebSocket.CLOSED);
    expect(result.current.state.lastErrorCode).toBeNull();
    act(() => result.current.connect());
    sockets[1]!.open();
    expect(connectEnvelope(sockets[1]!).data?.sessionId).toBe("session");
  });

  it("does not retake a seat from another tab when a cached page returns", async () => {
    render(
      <GameWebSocketProvider>
        <AutoConnectWebSocket />
      </GameWebSocketProvider>,
    );
    await waitFor(() => expect(sockets).toHaveLength(1));
    const first = sockets[0]!;
    act(() => {
      first.open();
      first.message({ type: "connected", data: { sessionId: "session", playerId: "me" } });
      first.message({ type: "error", data: { action: "draw", code: "session_not_found" } });
    });
    expect(first.readyState).toBe(FakeWebSocket.CLOSED);
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(sockets).toHaveLength(1);
  });

  it("retains a room only when reconnecting to the same seat", () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    const resume = (sessionId: string) => {
      act(() => {
        result.current.stop();
        result.current.connect();
        const socket = sockets.at(-1)!;
        socket.open();
        socket.message({ type: "connected", data: { sessionId, playerId: "me" } });
      });
    };
    resume("old");
    act(() => {
      sockets[0]!.message({
        type: "room_state",
        data: { room: { code: "HOUSE2", hostPlayerId: "me", phase: "lobby", players: [] } },
      });
    });
    resume("old");
    expect(result.current.state.room?.code).toBe("HOUSE2");
    resume("new");
    expect(result.current.state.room).toBeNull();
  });

  it("only updates subscribers whose selected state changed", async () => {
    const renders = { commands: 0, connection: 0, all: 0 };
    function Commands() {
      const { connect, updateTurnDrafts } = useGameCommands();
      renders.commands++;
      return (
        <>
          <button onClick={connect}>Connect</button>
          <button onClick={() => updateTurnDrafts({ compositions: [] })}>Sync</button>
        </>
      );
    }
    function Connection() {
      const { state } = useGameWebSocket(({ connectionStatus }) => ({ connectionStatus }));
      renders.connection++;
      return <p>{state.connectionStatus}</p>;
    }
    function Everything() {
      useGameWebSocket();
      renders.all++;
      return null;
    }
    render(
      <GameWebSocketProvider>
        <Commands />
        <Connection />
        <Everything />
      </GameWebSocketProvider>,
    );
    fireEvent.click(screen.getByText("Connect"));
    await act(async () => {
      sockets[0]!.open();
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session", playerId: "player" },
      });
    });
    expect(screen.getByText("connected")).toBeTruthy();
    const before = { ...renders };
    fireEvent.click(screen.getByText("Sync"));
    await act(async () =>
      sockets[0]!.message({
        type: "action_result",
        data: { action: "discard", ok: true, playerId: "player" },
      }),
    );
    expect(renders).toEqual(before);
    await act(async () => sockets[0]!.message({ type: "social_state", data: { userId: "user" } }));
    expect(renders).toEqual({ commands: 1, connection: before.connection, all: before.all + 1 });
  });

  it("correlates replies by request ID and ignores other players and unrelated broadcasts", async () => {
    let controller: ReturnType<typeof useGameWebSocket>;
    function Capture() {
      controller = useGameWebSocket();
      return null;
    }
    render(
      <GameWebSocketProvider>
        <Capture />
      </GameWebSocketProvider>,
    );
    await act(async () => {
      controller!.connect();
    });
    await act(async () => {
      sockets[0]!.open();
    });
    await act(async () => {
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    const settled: string[] = [];
    let first: Promise<unknown>, second: Promise<unknown>, other: Promise<unknown>;
    await act(async () => {
      first = controller!.discardCard(0, { rank: 7, suit: 0 }).then(() => settled.push("first"));
      second = controller!
        .discardCard(1, { rank: 8, suit: 0 })
        .catch((error: Error) => settled.push(error.message));
      other = controller!.removeFriend("friend").then(() => settled.push("other"));
    });
    const [firstRequest, secondRequest, otherRequest] = sockets[0]!.sent
      .slice(1)
      .map((frame) => JSON.parse(frame) as { requestId: string });
    expect(
      new Set([firstRequest!.requestId, secondRequest!.requestId, otherRequest!.requestId]).size,
    ).toBe(3);
    await act(async () => {
      for (const data of [
        { action: "discard", playerId: "player-2", ok: true, requestId: firstRequest!.requestId },
        { action: "draw", playerId: "player-1", ok: true, requestId: firstRequest!.requestId },
        { action: "discard", playerId: "player-1", ok: true, requestId: "unrelated" },
        { action: "discard", playerId: "player-1", ok: true },
      ])
        sockets[0]!.message({ type: "action_result", data });
      sockets[0]!.message({
        type: "error",
        data: { action: "discard", requestId: "unrelated", message: "unrelated error" },
      });
      for (const data of [
        { action: "draw", requestId: firstRequest!.requestId, message: "wrong action" },
        { requestId: firstRequest!.requestId, message: "missing action" },
        { action: "discard", message: "missing request ID" },
      ]) {
        sockets[0]!.message({ type: "error", data });
      }
    });
    expect(settled).toEqual([]);
    await act(async () => {
      sockets[0]!.message({
        type: "action_result",
        data: {
          action: "remove_friend",
          playerId: "player-1",
          ok: true,
          requestId: otherRequest!.requestId,
        },
      });
      await other!;
    });
    expect(settled).toEqual(["other"]);
    await act(async () => {
      sockets[0]!.message({
        type: "action_result",
        data: {
          action: "discard",
          playerId: "player-1",
          ok: true,
          requestId: firstRequest!.requestId,
        },
      });
      await first!;
    });
    expect(settled).toEqual(["other", "first"]);
    await act(async () => {
      sockets[0]!.message({
        type: "error",
        data: {
          action: "discard",
          code: "cards_not_in_hand",
          message: "card unavailable",
          requestId: secondRequest!.requestId,
        },
      });
      await second!;
    });
    expect(settled).toEqual(["other", "first", "card unavailable"]);
    let disconnected: Promise<unknown>;
    await act(async () => {
      disconnected = controller!.removeFriend("another").catch((error: Error) => error.message);
      controller!.disconnect();
      expect(await disconnected!).toBe("connection_lost");
    });
  });

  it("times out a missing reply and cleans up pending commands on unmount", async () => {
    let controller: ReturnType<typeof useGameWebSocket>;
    function Capture() {
      controller = useGameWebSocket();
      return null;
    }
    const view = render(
      <GameWebSocketProvider>
        <Capture />
      </GameWebSocketProvider>,
    );
    await act(async () => {
      controller!.connect();
      sockets[0]!.open();
    });
    vi.useFakeTimers();
    try {
      let pending: Promise<unknown>;
      await act(async () => {
        pending = controller!.removeFriend("friend").catch((error: Error) => error.message);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000);
      });
      expect(await pending!).toBe("command_timeout");
      let abandoned: Promise<unknown>;
      await act(async () => {
        abandoned = controller!.removeFriend("friend").catch((error: Error) => error.message);
        view.unmount();
      });
      expect(await abandoned!).toBe("connection_lost");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("restores the server session id when reconnecting", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    const initialSessionId = screen.getByTestId("session-id").textContent;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));

    await act(async () => {
      sockets[0]!.open();
    });
    expect(connectEnvelope(sockets[0]!)).toEqual({
      type: "connect",
      data: { sessionId: initialSessionId },
    });

    await act(async () => {
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() => expect(screen.getByTestId("session-id").textContent).toBe("session-1"));

    await act(async () => {
      sockets[0]!.close();
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("disconnected"),
    );
    await waitFor(() => expect(sockets).toHaveLength(2), { timeout: 1_500 });

    await act(async () => {
      sockets[1]!.open();
    });

    expect(connectEnvelope(sockets[1]!)).toEqual({
      type: "connect",
      data: { sessionId: "session-1" },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(3));

    await act(async () => {
      sockets[2]!.open();
    });

    expect(connectEnvelope(sockets[2]!)).toEqual({
      type: "connect",
      data: { sessionId: "session-1" },
    });
  });

  it("keeps the session scoped to the provider that connected", async () => {
    render(
      <>
        <div data-testid="first-provider">
          <GameWebSocketProvider>
            <Harness />
          </GameWebSocketProvider>
        </div>
        <div data-testid="second-provider">
          <GameWebSocketProvider>
            <Harness />
          </GameWebSocketProvider>
        </div>
      </>,
    );
    const first = within(screen.getByTestId("first-provider"));
    const second = within(screen.getByTestId("second-provider"));
    await act(async () => fireEvent.click(first.getByRole("button", { name: "Connect" })));
    await act(async () => {
      const socket = sockets[0]!;
      socket.open();
      socket.message({ type: "connected", data: { sessionId: "first", playerId: "player" } });
    });

    expect(first.getByTestId("session-id").textContent).toBe("first");
    expect(second.getByTestId("session-id").textContent).toBe("");
  });

  it("ignores messages from a socket after it has closed", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Connect" })));
    await act(async () => {
      const socket = sockets[0]!;
      socket.open();
      socket.close();
      socket.message({ type: "connected", data: { sessionId: "stale", playerId: "player" } });
    });

    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("session-id").textContent).toBe("");
  });

  it("keeps retrying until the server accepts a connection again", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));

    await act(async () => {
      sockets[0]!.open();
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
    const lastErrorId = screen.getByTestId("last-error-id").textContent;

    await act(async () => sockets[0]!.close());
    await waitFor(() => expect(sockets).toHaveLength(2), { timeout: 1_500 });

    await act(async () => sockets[1]!.error());
    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("last-error-id").textContent).toBe(lastErrorId);
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
    await waitFor(() => expect(sockets).toHaveLength(3), { timeout: 2_000 });

    await act(async () => {
      sockets[2]!.open();
      sockets[2]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
  });

  it("keeps retrying when session verification is temporarily unavailable", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));

    await act(async () => {
      sockets[0]!.open();
      sockets[0]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
    const lastErrorId = screen.getByTestId("last-error-id").textContent;

    await act(async () => {
      sockets[0]!.onclose?.({ code: 1008, reason: "internal_error" } as CloseEvent);
    });
    await waitFor(() => expect(sockets).toHaveLength(2), { timeout: 1500 });
    await act(async () => {
      sockets[1]!.open();
      sockets[1]!.message({ type: "error", data: { action: "connect", code: "internal_error" } });
    });
    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("last-error-id").textContent).toBe(lastErrorId);
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
    await waitFor(() => expect(sockets).toHaveLength(3), { timeout: 2_000 });

    await act(async () => {
      sockets[2]!.open();
      sockets[2]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
  });

  it("clears private data and stops reconnecting after revocation or a takeover", async () => {
    vi.useFakeTimers();
    try {
      render(
        <GameWebSocketProvider>
          <Harness />
        </GameWebSocketProvider>,
      );
      for (const [i, reason] of ["auth_required", "close", "session_not_found"].entries()) {
        await act(async () => {
          fireEvent.click(screen.getByRole("button", { name: "Connect" }));
          const socket = sockets[i]!;
          socket.open();
          socket.message({ type: "connected", data: { sessionId: "old", playerId: "me" } });
          socket.message({ type: "social_state", data: { userId: "user-1" } });
          socket.message({
            type: "room_state",
            data: { room: { code: "HOUSE2", hostPlayerId: "me", phase: "lobby", players: [] } },
          });
          if (reason === "close")
            socket.onclose?.({ code: 1008, reason: "auth_required" } as CloseEvent);
          else socket.message({ type: "error", data: { action: "draw", code: reason } });
          vi.advanceTimersByTime(6000);
        });
        expect(sockets).toHaveLength(i + 1);
        const replaced = reason === "session_not_found";
        expect(screen.getByTestId("connection-status").textContent).toBe(
          replaced ? "replaced" : "expired",
        );
        expect(screen.getByTestId("last-error-code").textContent).toBe(
          replaced ? reason : "auth_required",
        );
        expect(screen.getByTestId("session-id").textContent).toBe("");
        expect(screen.getByTestId("room-code").textContent).toBe("");
        expect(screen.getByTestId("social-user-id").textContent).toBe("");
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears social data on a manual disconnect", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());
    await act(async () => {
      sockets[0]!.message({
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
    try {
      await act(async () => sendInvite("invite-1", now + 1_000));
      expect(notifications.textContent).toContain("1");

      await act(async () => vi.advanceTimersByTimeAsync(1_001));
      expect(notifications.textContent).not.toContain("1");

      vi.setSystemTime(now + 3_000);
      await act(async () => sendInvite("invite-2", now + 2_000));
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(notifications.textContent).not.toContain("1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps quick-game results when the final game snapshot broadcast is missed", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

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
      sockets[0]!.message({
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
      sockets[0]!.message({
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
      sockets[0]!.message({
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
    act(() => sockets[0]!.message({ type: "room_state", data: { room: { ...lobby, rematch } } }));
    expect(screen.getByTestId("completed-game-phase").textContent).toBe("game_over");
    act(() =>
      sockets[0]!.message({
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
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    await act(async () => {
      sockets[0]!.message({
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
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    await act(async () => {
      sockets[0]!.message({ type: "toString", data: null });
    });

    expect(screen.getByTestId("last-error-code").textContent).toBe("unknown_message_type");
  });

  it("sends the selected card value with discard actions", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    fireEvent.click(screen.getByRole("button", { name: "Discard test card" }));
    fireEvent.click(screen.getByRole("button", { name: "Play and discard test card" }));

    expect(JSON.parse(sockets[0]!.sent.at(-2) ?? "{}")).toEqual({
      type: "discard",
      requestId: expect.any(String),
      data: { cardIndex: 4, card: { rank: 12, suit: 2 } },
    });
    expect(JSON.parse(sockets[0]!.sent.at(-1) ?? "{}")).toEqual({
      type: "play_and_discard",
      requestId: expect.any(String),
      data: {
        compositions: [],
        additions: [],
        reclaims: [],
        cardIndex: 1,
        card: { isJoker: true },
      },
    });
  });

  it("keeps passive draft rejections silent even after an intervening state broadcast", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    fireEvent.click(screen.getByRole("button", { name: "Sync drafts" }));

    await act(async () => {
      sockets[0]!.message({ type: "game_state", data: { game: null } });
      sockets[0]!.message({
        type: "error",
        data: {
          action: "draft_update",
          code: "not_your_turn",
          message: "not your turn",
        },
      });
    });

    expect(screen.getByTestId("last-error").textContent).toBe("");
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
  });

  it("still presents not-your-turn errors from explicit player actions", async () => {
    render(
      <GameWebSocketProvider>
        <Harness />
      </GameWebSocketProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    });
    await waitFor(() => expect(sockets).toHaveLength(1));
    await act(async () => sockets[0]!.open());

    await act(async () => {
      sockets[0]!.message({
        type: "error",
        data: { action: "discard", code: "not_your_turn", message: "not your turn" },
      });
    });

    expect(screen.getByTestId("last-error-code").textContent).toBe("not_your_turn");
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

    // A structurally identical room in a later game_state preserves the room reference.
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

    // Compact draft_update updates draftCompositions without replacing room.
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

    // Mismatched turn draft_update is ignored.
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
