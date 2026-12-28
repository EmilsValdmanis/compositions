// @vitest-environment jsdom
import "#/test/popovers";
import "#/test/player-links";
import type { GameSnapshot, PlayerSnapshot } from "@compositions/protocol";

const { act, cleanup, fireEvent, render, screen, within } = await import("@testing-library/react");
const { afterEach, describe, expect, it, vi } = await import("bun:test");
const { PlayerStrip } = await import("./player-strip");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const avery: PlayerSnapshot = {
  playerId: "player-1",
  name: "Avery",
  connected: true,
  seat: 0,
  isHost: false,
  canReconnect: false,
};
const game = {
  turn: { playerId: avery.playerId },
  players: [{ playerId: avery.playerId, handCount: 9 }],
} as GameSnapshot;

describe("PlayerStrip", () => {
  it("keeps the host and connection status with the right player in the lobby", () => {
    const guest = { ...avery, playerId: "player-2", seat: 1, name: "Devon", connected: false };
    render(<PlayerStrip players={[{ ...avery, isHost: true }, guest]} game={null} />);
    const [host, other] = screen.getAllByRole("listitem");
    expect(within(host!).getByText("Avery")).toBeTruthy();
    expect(within(host!).getByTitle("Host")).toBeTruthy();
    expect(within(host!).getByTitle("Online")).toBeTruthy();
    expect(within(other!).getByText("Devon")).toBeTruthy();
    expect(within(other!).getByTitle("Offline")).toBeTruthy();
    expect(within(other!).queryByTitle("Host")).toBeNull();
  });

  it("announces the current player until the turn passes", () => {
    const view = render(<PlayerStrip players={[avery]} game={game} />);
    expect(screen.getByRole("listitem", { current: true })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Avery’s turn" })).toBeTruthy();
    view.rerender(
      <PlayerStrip
        players={[avery]}
        game={{ ...game, turn: { ...game.turn, playerId: "player-2" } }}
      />,
    );
    expect(screen.queryByRole("listitem", { current: true })).toBeNull();
    expect(screen.queryByRole("status", { name: "Avery’s turn" })).toBeNull();
  });

  it("offers a profile and sends a friend request for the player chosen in the menu", async () => {
    const onSendFriendRequest = vi.fn(async () => undefined);
    const player = { ...avery, userId: "account-7" };
    render(
      <PlayerStrip
        players={[player]}
        game={game}
        presentation="menu"
        onSendFriendRequest={onSendFriendRequest}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open Avery’s menu" }));
    const profile = await screen.findByRole("menuitem", { name: "View profile" });
    expect(profile.getAttribute("href")).toBe("/players/account-7");
    await act(async () => fireEvent.click(screen.getByRole("menuitem", { name: "Add friend" })));
    expect(onSendFriendRequest).toHaveBeenCalledExactlyOnceWith("account-7");
  });

  it("marks a forfeited player without announcing their turn", () => {
    const player = { ...avery, connected: false, forfeited: true };
    render(<PlayerStrip players={[player]} game={game} />);
    expect(screen.getByLabelText("Avery forfeited")).toBeTruthy();
    expect(screen.queryByRole("listitem", { current: true })).toBeNull();
    expect(screen.queryByLabelText("Avery’s turn")).toBeNull();
  });

  it("only highlights a settled last card on an active board", () => {
    const players = [avery];
    const game = {
      phase: 1,
      turn: { playerId: avery.playerId, hasDrawn: true },
      players: [{ playerId: avery.playerId, handCount: 3 }],
    } as GameSnapshot;
    const view = render(
      <PlayerStrip presentation="board" players={players} game={game} stagedCardCount={2} />,
    );
    const preview = screen.getByLabelText("1 card");
    const icon = preview.querySelector("svg");
    const count = preview.querySelector("number-flow-react");
    expect(icon).toBeTruthy();
    expect(count).toBeTruthy();
    expect(view.container.querySelector("[data-last-card]")).toBeNull();

    const settled = {
      ...game,
      turn: { ...game.turn, playerId: "b", hasDrawn: false },
      players: [{ ...game.players[0]!, handCount: 1 }],
    };
    view.rerender(<PlayerStrip presentation="board" players={players} game={settled} />);
    const badge = screen.getByLabelText("Avery has 1 card left");
    expect(badge.hasAttribute("data-last-card")).toBe(true);
    expect(badge.querySelector("svg")).toBe(icon);
    expect(badge.querySelector("number-flow-react")).toBe(count);
    view.rerender(
      <PlayerStrip presentation="board" players={players} game={{ ...settled, phase: 2 }} />,
    );
    expect(view.container.querySelector("[data-last-card]")).toBeNull();
  });

  it("anchors card transfers to the player's card-count badge", () => {
    render(<PlayerStrip players={[avery]} game={game} />);

    expect(document.querySelector('[data-card-motion-player="player-1"]')).toBe(
      screen.getByLabelText("9 cards"),
    );
  });

  it("shows each emote above the list and removes it when the animation finishes", async () => {
    vi.useFakeTimers();
    const players: PlayerSnapshot[] = [
      {
        ...avery,
        activeEmote: {
          id: "emote-1",
          emoji: "🔥",
          expiresAt: new Date(Date.now() + 4000).toISOString(),
        },
      },
    ];

    const view = render(<PlayerStrip players={players} game={null} />);

    const emote = screen.getByLabelText("Player emote");
    expect(emote.parentElement).toBe(document.body);
    expect(emote.textContent).toContain("Avery 🔥");

    await act(async () => vi.advanceTimersByTime(4_000));
    expect(screen.queryByLabelText("Player emote")).toBeNull();

    const next = players.map((player) => ({
      ...player,
      activeEmote: {
        id: "emote-2",
        emoji: "👏",
        expiresAt: new Date(Date.now() + 4000).toISOString(),
      },
    }));
    view.rerender(<PlayerStrip players={next} game={null} />);
    expect(screen.getByLabelText("Player emote").textContent).toContain("Avery 👏");
  });
});
