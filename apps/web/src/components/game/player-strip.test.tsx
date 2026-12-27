// @vitest-environment jsdom
import { type GameSnapshot, type PlayerSnapshot } from "@compositions/protocol";

const { act, cleanup, render, screen } = await import("@testing-library/react");
const { afterEach, describe, expect, it, vi } = await import("bun:test");
const { PlayerStrip } = await import("#/components/game/player-strip");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PlayerStrip", () => {
  it("composes player rows from item primitives", () => {
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: false,
        canReconnect: false,
      },
    ];

    const { container } = render(<PlayerStrip players={players} game={null} />);

    expect(container.querySelector('[data-slot="item-group"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="item"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="item-media"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="item-content"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="item-actions"]')).toBeTruthy();
  });

  it("marks the active player with a turn indicator and a screen reader announcement", () => {
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: false,
        canReconnect: false,
      },
    ];
    const game = {
      turn: { playerId: "player-1" },
      players: [{ playerId: "player-1", handCount: 9 }],
    } as GameSnapshot;

    const { container } = render(<PlayerStrip players={players} game={game} />);

    const activePlayer = container.querySelector('[data-slot="item"]');

    expect(activePlayer?.getAttribute("data-variant")).toBe("outline");
    expect(activePlayer?.getAttribute("data-active-turn")).toBe("true");
    expect(activePlayer?.getAttribute("aria-current")).toBe("true");
    expect(activePlayer?.querySelector(".player-turn-indicator")).toBeTruthy();
    expect(screen.getByTitle("Online").getAttribute("data-variant")).toBe("default");
    expect(screen.getByLabelText("Avery’s turn")).toBeTruthy();
    expect(container.querySelector('[data-slot="turn-token"]')).toBeNull();
  });

  it("uses compact, borderless rows in a menu presentation", () => {
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: false,
        canReconnect: false,
      },
    ];
    const game = {
      turn: { playerId: "player-1" },
      players: [{ playerId: "player-1", handCount: 9 }],
    } as GameSnapshot;

    const { container } = render(<PlayerStrip players={players} game={game} presentation="menu" />);

    expect(
      container.querySelector('[data-slot="item-group"]')?.getAttribute("data-presentation"),
    ).toBe("menu");
    expect(container.querySelector('[data-slot="item"]')?.getAttribute("data-variant")).toBe(
      "default",
    );
    expect(container.querySelector('[data-slot="avatar"]')?.className).toContain("size-8");
  });

  it("shows a skull instead of the active-turn treatment for a forfeited player", () => {
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: false,
        seat: 0,
        isHost: false,
        canReconnect: false,
        forfeited: true,
      },
    ];

    render(<PlayerStrip players={players} game={null} />);

    expect(screen.getByLabelText("Avery forfeited")).toBeTruthy();
    expect(screen.queryByLabelText("Avery’s turn")).toBeNull();
  });

  it("only highlights a settled last card on an active board", () => {
    const players = [
      {
        playerId: "a",
        name: "Avery",
        seat: 0,
        connected: true,
        isHost: false,
        canReconnect: false,
      },
    ];
    const game = {
      phase: 1,
      turn: { playerId: "a", hasDrawn: true },
      players: [{ playerId: "a", handCount: 3 }],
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
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: false,
        canReconnect: false,
      },
    ];
    const game = {
      turn: { playerId: "player-2" },
      players: [{ playerId: "player-1", handCount: 9 }],
    } as GameSnapshot;

    render(<PlayerStrip players={players} game={game} />);

    expect(document.querySelector('[data-card-motion-player="player-1"]')).toBe(
      screen.getByLabelText("9 cards"),
    );
  });

  it("shows each emote above the list and removes it when the animation finishes", async () => {
    vi.useFakeTimers();
    const players: PlayerSnapshot[] = [
      {
        playerId: "player-1",
        name: "Avery",
        connected: true,
        seat: 0,
        isHost: false,
        canReconnect: false,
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
    expect(emote.classList.contains("fixed")).toBe(true);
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
