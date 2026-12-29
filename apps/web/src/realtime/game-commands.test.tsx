// @vitest-environment jsdom
import { connectHarness, sockets } from "./test/socket";

const { act, fireEvent, render, renderHook, screen } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameWebSocketProvider, useGameWebSocket } = await import("./game-websocket-provider");

describe("Game commands", () => {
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
  });

  it("sends the selected card value with discard actions", async () => {
    const socket = await connectHarness();
    await act(async () => socket.open());

    fireEvent.click(screen.getByRole("button", { name: "Discard test card" }));
    fireEvent.click(screen.getByRole("button", { name: "Play and discard test card" }));

    expect(JSON.parse(socket.sent.at(-2) ?? "{}")).toEqual({
      type: "discard",
      requestId: expect.any(String),
      data: { cardIndex: 4, card: { rank: 12, suit: 2 } },
    });
    expect(JSON.parse(socket.sent.at(-1) ?? "{}")).toEqual({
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

  it("keeps background sync failures silent while the socket is opening or fails to send", () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    act(() => result.current.connect());
    const socket = sockets[0]!;
    const sync = () => {
      result.current.setHandOrder(1, []);
      result.current.updateTurnDrafts({ compositions: [] });
    };
    act(sync);
    expect(result.current.state.lastErrorCode).toBeNull();
    act(() => socket.open());
    socket.send = () => {
      throw new Error("send failed");
    };
    act(sync);
    expect(result.current.state.lastErrorCode).toBeNull();
    act(() => result.current.drawFromDeck());
    expect(result.current.state.lastErrorCode).toBe("send_failed");
  });

  it.each(["draft_update", "set_hand_order"])(
    "keeps passive %s rejections silent after a state broadcast",
    async (action) => {
      const socket = await connectHarness();
      await act(async () => socket.open());

      fireEvent.click(screen.getByRole("button", { name: "Sync drafts" }));

      await act(async () => {
        socket.message({ type: "game_state", data: { game: null } });
        socket.message({
          type: "error",
          data: {
            action,
            code: "not_your_turn",
            message: "not your turn",
          },
        });
      });

      expect(screen.getByTestId("last-error").textContent).toBe("");
      expect(screen.getByTestId("last-error-code").textContent).toBe("");
    },
  );

  it("routes draft errors to the submitting board and reports unrelated errors globally", async () => {
    const { result } = renderHook(() => useGameWebSocket(), { wrapper: GameWebSocketProvider });
    act(() => result.current.connect());
    const socket = sockets[0]!;
    act(() => socket.open());
    const play = { compositions: [], additions: [], reclaims: [] };
    await act(async () => {
      const reply = result.current.playTableAndDiscard(play, 0, { rank: 7, suit: 2 });
      const { requestId } = JSON.parse(socket.sent.at(-1)!);
      socket.message({
        type: "error",
        data: { action: "play_and_discard", requestId, code: "invalid_composition" },
      });
      await expect(reply).rejects.toThrow("invalid_composition");
    });
    expect(result.current.state.lastErrorCode).toBeNull();

    act(() => {
      socket.message({
        type: "error",
        data: { action: "play_and_discard", code: "not_your_turn" },
      });
    });
    expect(result.current.state.lastErrorCode).toBe("not_your_turn");
  });
});
