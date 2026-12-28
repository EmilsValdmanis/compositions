import type { ReactNode } from "react";

const { act, cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { afterEach, beforeEach, expect, vi } = await import("bun:test");

await vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useRouteContext: () => ({ session: { user: { id: "player" } } }) }),
  useNavigate: () => vi.fn(),
}));

const { GameWebSocketProvider, useGameWebSocket } = await import("../game-websocket-provider");

export const sockets: FakeWebSocket[] = [];

export class FakeWebSocket {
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

export function Harness({ children }: { children?: ReactNode }) {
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

beforeEach(() => {
  vi.stubEnv("VITE_GAME_SERVER_URL", "ws://localhost:8080");
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  cleanup();
  sockets.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

export async function connectHarness() {
  render(
    <GameWebSocketProvider>
      <Harness />
    </GameWebSocketProvider>,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  });
  await waitFor(() => expect(sockets).toHaveLength(1));
  return sockets[0]!;
}
