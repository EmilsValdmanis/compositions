// @vitest-environment jsdom
import { StrictMode } from "react";
import { connectHarness, FakeWebSocket, Harness, sockets } from "./test/socket";

const { act, fireEvent, render, renderHook, screen, waitFor, within } =
  await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameWebSocketProvider, useGameWebSocket, useGameCommands } =
  await import("./game-websocket-provider");
const { AutoConnectWebSocket } = await import("./auto-connect-websocket");

function connectEnvelope(socket: FakeWebSocket) {
  return JSON.parse(socket.sent[0] ?? "{}") as {
    type?: string;
    data?: { sessionId?: string };
  };
}

async function expectReconnectAfter(delay: number, socketCount: number) {
  await act(async () => vi.advanceTimersByTimeAsync(delay - 1));
  expect(sockets).toHaveLength(socketCount - 1);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(sockets).toHaveLength(socketCount);
}

describe("GameWebSocketProvider", () => {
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

    vi.useFakeTimers();
    await act(async () => {
      sockets[0]!.close();
    });
    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    await expectReconnectAfter(500, 2);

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
    expect(sockets).toHaveLength(3);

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
    const socket = await connectHarness();

    await act(async () => {
      socket.open();
      socket.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
    vi.useFakeTimers();
    const lastErrorId = screen.getByTestId("last-error-id").textContent;

    await act(async () => socket.close());
    await expectReconnectAfter(500, 2);

    await act(async () => sockets[1]!.error());
    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("last-error-id").textContent).toBe(lastErrorId);
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
    await expectReconnectAfter(1_000, 3);

    await act(async () => {
      sockets[2]!.open();
      sockets[2]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    expect(screen.getByTestId("connection-status").textContent).toBe("connected");
  });

  it("keeps retrying when session verification is temporarily unavailable", async () => {
    const socket = await connectHarness();

    await act(async () => {
      socket.open();
      socket.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    await waitFor(() =>
      expect(screen.getByTestId("connection-status").textContent).toBe("connected"),
    );
    vi.useFakeTimers();
    const lastErrorId = screen.getByTestId("last-error-id").textContent;

    await act(async () => {
      socket.onclose?.({ code: 1008, reason: "internal_error" } as CloseEvent);
    });
    await expectReconnectAfter(500, 2);
    await act(async () => {
      sockets[1]!.open();
      sockets[1]!.message({ type: "error", data: { action: "connect", code: "internal_error" } });
    });
    expect(screen.getByTestId("connection-status").textContent).toBe("disconnected");
    expect(screen.getByTestId("last-error-id").textContent).toBe(lastErrorId);
    expect(screen.getByTestId("last-error-code").textContent).toBe("");
    await expectReconnectAfter(1_000, 3);

    await act(async () => {
      sockets[2]!.open();
      sockets[2]!.message({
        type: "connected",
        data: { sessionId: "session-1", playerId: "player-1" },
      });
    });
    expect(screen.getByTestId("connection-status").textContent).toBe("connected");
  });

  it("clears private data and stops reconnecting after revocation or a takeover", async () => {
    vi.useFakeTimers();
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
  });
});
