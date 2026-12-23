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
    render(
      <GameBoardPlayers
        players={[]}
        game={null}
        spectatorCount={0}
        hasDraftedCompositions={false}
        onResetDraftCompositions={() => {}}
        onSendEmote={() => {}}
      />,
    );

    expect(screen.queryByLabelText("Spectators: 0")).toBeNull();
  });

  it("shows the spectator badge when somebody is watching", () => {
    render(
      <GameBoardPlayers
        players={[]}
        game={null}
        spectatorCount={2}
        hasDraftedCompositions={false}
        onResetDraftCompositions={() => {}}
        onSendEmote={() => {}}
      />,
    );

    expect(screen.getByLabelText("Spectators: 2")).toBeTruthy();
  });

  it("hides the current results table when not in a game", () => {
    render(
      <GameBoardPlayers
        players={[]}
        game={null}
        hasDraftedCompositions={false}
        compactOnMobile
        onResetDraftCompositions={() => {}}
        onSendEmote={() => {}}
      />,
    );

    expect(screen.queryByRole("button", { name: "Results" })).toBeNull();
  });

  it("opens the current results table from the icon button", () => {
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
        name: "Blair",
        connected: true,
        seat: 1,
        isHost: false,
        canReconnect: true,
      },
    ];
    const game = {
      turn: { playerId: "player-1" },
      players: [
        { playerId: "player-1", handCount: 6, totalPoints: 42 },
        { playerId: "player-2", handCount: 9, totalPoints: 18 },
      ],
    } as GameSnapshot;

    render(
      <GameBoardPlayers
        players={players}
        game={game}
        hasDraftedCompositions={false}
        onResetDraftCompositions={() => {}}
        onSendEmote={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Results" }));

    const table = screen.getByRole("table");
    expect(within(table).getByText("Blair")).toBeTruthy();
    expect(within(table).getByText("18")).toBeTruthy();
    expect(within(table).queryByRole("columnheader", { name: "Cards" })).toBeNull();
    expect(within(table).queryByText("6")).toBeNull();
    expect(within(table).queryByText("9")).toBeNull();
    expect(screen.queryByText("online")).toBeNull();
    expect(table.querySelectorAll('[data-slot="avatar"]')).toHaveLength(2);
    expect(within(table).getByText("A")).toBeTruthy();
    expect(within(table).getByText("B")).toBeTruthy();
    expect(table.querySelectorAll('[data-slot="avatar-badge"]')).toHaveLength(2);
    expect(
      screen
        .getByRole("heading", { name: "Results" })
        .querySelector('[data-slot="scoreboard-title-icon"]'),
    ).toBeTruthy();
  });
});
