// @vitest-environment jsdom

import "#/test/popovers";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "bun:test";
import { GameBoardPlayers } from "#/components/game/game-board-players";
import { type GameSnapshot, type PlayerSnapshot } from "@compositions/protocol";

// jsdom does not animate the number-flow custom element.
await vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

afterEach(cleanup);

describe("GameBoardPlayers", () => {
  it("hides the spectator badge when nobody is watching", () => {
    render(<GameBoardPlayers players={[]} game={null} spectatorCount={0} onSendEmote={() => {}} />);

    expect(screen.queryByLabelText("Spectators: 0")).toBeNull();
  });

  it("shows the spectator badge when somebody is watching", () => {
    render(<GameBoardPlayers players={[]} game={null} spectatorCount={2} onSendEmote={() => {}} />);

    expect(screen.getByLabelText("Spectators: 2")).toBeTruthy();
  });

  it("hides the current results table when not in a game", () => {
    render(<GameBoardPlayers players={[]} game={null} onSendEmote={() => {}} />);

    expect(screen.queryByRole("button", { name: "Results" })).toBeNull();
  });

  it("keeps full names and points in the scoreboard and first names and card counts on the board", () => {
    const players: PlayerSnapshot[] = [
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
        name: "Blair Morgan",
        connected: true,
        seat: 1,
        isHost: false,
        canReconnect: true,
      },
    ];
    const game = {
      turn: { playerId: "player-1" },
      dealerIndex: 0,
      players: [
        { playerId: "player-1", handCount: 6, totalPoints: 42 },
        { playerId: "player-2", handCount: 9, totalPoints: 18 },
      ],
    } as GameSnapshot;

    const view = render(<GameBoardPlayers players={players} game={game} onSendEmote={() => {}} />);

    expect(screen.getByLabelText("Dealer: Avery")).toBeTruthy();
    expect(screen.getByText("Avery")).toBeTruthy();
    expect(screen.getByText("Blair")).toBeTruthy();
    expect(screen.queryByText("Blair Morgan")).toBeNull();
    expect(screen.getByLabelText("9 cards")).toBeTruthy();
    expect(screen.queryByText("18")).toBeNull();
    expect(screen.queryByText("42")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Results" }));

    const table = screen.getByRole("table");
    expect(within(table).getByText("Blair Morgan")).toBeTruthy();
    expect(within(table).getByText("18")).toBeTruthy();
    expect(within(table).queryByRole("columnheader", { name: "Cards" })).toBeNull();
    expect(within(table).queryByText("6")).toBeNull();
    expect(within(table).queryByText("9")).toBeNull();
    expect(screen.queryByText("online")).toBeNull();
    expect(table.querySelectorAll('[data-slot="avatar"]')).toHaveLength(2);
    expect(within(table).getByRole("img", { name: "Avery" }).getAttribute("src")).toBe(
      "/tide/seat-0.svg",
    );
    expect(within(table).getByRole("img", { name: "Blair Morgan" }).getAttribute("src")).toBe(
      "/tide/seat-1.svg",
    );
    expect(table.querySelectorAll('[data-slot="avatar-badge"]')).toHaveLength(2);
    const tied = [{ ...game.players[1]!, totalPoints: 42, forfeited: true }, game.players[0]!];
    view.rerender(
      <GameBoardPlayers
        players={players}
        game={{ ...game, players: tied }}
        readyPlayerIds={["player-1"]}
        onSendEmote={() => {}}
      />,
    );
    expect(screen.getByLabelText("Avery is ready")).toBeTruthy();
    expect(within(table).getAllByRole("row")[1]?.textContent).toContain("Avery");
    expect(within(table).getByLabelText("Blair Morgan forfeited")).toBeTruthy();
    expect(
      screen
        .getByRole("heading", { name: "Results" })
        .querySelector('[data-slot="scoreboard-title-icon"]'),
    ).toBeTruthy();
  });
});
