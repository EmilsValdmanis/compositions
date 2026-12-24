// @vitest-environment jsdom

import "#/test/popovers";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import { type GameSnapshot, type PlayerSnapshot, type RoomSnapshot } from "@compositions/protocol";

await vi.mock("#/components/ui/animated-number", () => ({
  AnimatedNumber: ({
    value,
    prefix,
    trend,
  }: {
    value: number;
    prefix?: string;
    trend?: number;
  }) => (
    <span data-number-trend={trend}>
      {prefix}
      {value}
    </span>
  ),
}));

await vi.mock("#/components/game/game-board-players", () => ({
  GameBoardPlayers: () => null,
}));

const { fireCelebrationConfettiMock, fireStreamingCelebrationConfettiMock } = vi.hoisted(() => ({
  fireCelebrationConfettiMock: vi.fn(),
  fireStreamingCelebrationConfettiMock: vi.fn(),
}));

await vi.mock("#/lib/confetti", () => ({
  fireCelebrationConfetti: fireCelebrationConfettiMock,
  fireStreamingCelebrationConfetti: fireStreamingCelebrationConfettiMock,
}));

const { GameResultsView } = await import("#/components/game/game-results-view");

const players: PlayerSnapshot[] = [
  {
    playerId: "winner",
    name: "Avery",
    connected: true,
    seat: 0,
    isHost: true,
    canReconnect: true,
  },
  {
    playerId: "flying",
    name: "Blair",
    connected: true,
    seat: 1,
    isHost: false,
    canReconnect: true,
  },
];

const room: RoomSnapshot = {
  code: "ROOM",
  phase: "round_over",
  hostPlayerId: "winner",
  players,
};

const game: GameSnapshot = {
  phase: 2,
  round: 4,
  dealerIndex: 0,
  roundWinnerIndex: 0,
  turn: {
    number: 8,
    playerIndex: 0,
    playerId: "winner",
    hasDrawn: false,
    mustUseDiscardDraw: false,
  },
  players: [
    {
      playerId: "winner",
      handCount: 0,
      totalPoints: 90,
      pointsGained: 0,
      unadjustedTotalPoints: 90,
      hasOpened: true,
    },
    {
      playerId: "flying",
      handCount: 2,
      hand: [],
      totalPoints: 89,
      pointsGained: 12,
      unadjustedTotalPoints: 107,
      hasOpened: true,
    },
  ],
  hand: [],
  drawPileCount: 0,
  discardPile: [],
  activeCompositions: [],
};

describe("GameResultsView score reveal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fireCelebrationConfettiMock.mockClear();
    fireStreamingCelebrationConfettiMock.mockClear();
  });

  afterEach(() => {
    cleanup();
    // Let Motion finish its outstanding frame before replacing the fake clock.
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it("opens remaining cards outside the animated, right-aligned score cell", async () => {
    const hand = [
      { rank: 5, suit: 3 },
      { rank: 6, suit: 3 },
    ];
    const view = render(
      <GameResultsView
        room={room}
        game={{ ...game, players: [game.players[0]!, { ...game.players[1]!, hand }] }}
        players={players}
        playerId="flying"
        dealChoice={{ pendingDealChoice: null, dealChooserName: null, isDealChooser: false }}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );
    const title = "Blair’s remaining cards";
    const trigger = view.getByRole("button", { name: title });
    expect(trigger.hasAttribute("title")).toBe(false);
    await act(async () => {
      fireEvent.click(trigger);
    });
    const panel = view.getByRole("dialog", { name: title });
    expect(panel.closest("td")).toBeNull();
    expect(panel.classList.contains("text-left")).toBe(true);
    expect(panel.querySelectorAll("[data-game-card]")).toHaveLength(2);
  });

  it("renders previous, over-100, and adjusted score states in order", async () => {
    const view = render(
      <GameResultsView
        room={room}
        game={game}
        players={players}
        playerId="flying"
        dealChoice={{
          pendingDealChoice: null,
          dealChooserName: null,
          isDealChooser: false,
        }}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );

    const flyingScore = view.container.querySelector<HTMLElement>('[data-flying="true"]');
    expect(flyingScore?.dataset.scorePhase).toBe("previous");
    expect(flyingScore?.textContent).toContain("95");

    await act(async () => vi.advanceTimersByTime(700));
    expect(flyingScore?.dataset.scorePhase).toBe("counting");
    expect(flyingScore?.querySelector("[data-score-total]")?.textContent).toBe("95");
    expect(
      flyingScore
        ?.querySelector("[data-score-total] [data-number-trend]")
        ?.getAttribute("data-number-trend"),
    ).toBe("1");
    expect(view.container.querySelector("[data-points-arrival]")).toBeNull();

    await act(async () => vi.advanceTimersByTime(310));
    const halfwayScore = Number(
      flyingScore?.querySelector("[data-score-total]")?.textContent ?? "0",
    );
    expect(halfwayScore).toBeGreaterThan(95);
    expect(halfwayScore).toBeLessThan(107);

    await act(async () => vi.advanceTimersByTime(310));
    expect(flyingScore?.dataset.scorePhase).toBe("round");
    expect(flyingScore?.textContent).toContain("107");

    await act(async () => vi.advanceTimersByTime(180));
    expect(flyingScore?.dataset.scorePhase).toBe("adjusting");
    expect(
      flyingScore
        ?.querySelector("[data-score-total] [data-number-trend]")
        ?.getAttribute("data-number-trend"),
    ).toBe("-1");
    expect(flyingScore?.querySelector("[data-flying-icon]")).toBeNull();

    await act(async () => vi.advanceTimersByTime(260));
    const halfwayAdjustment = Number(
      flyingScore?.querySelector("[data-score-total]")?.textContent ?? "0",
    );
    expect(halfwayAdjustment).toBeGreaterThan(89);
    expect(halfwayAdjustment).toBeLessThan(107);
    expect(flyingScore?.querySelector("[data-flying-icon]")).toBeNull();

    await act(async () => vi.advanceTimersByTime(260));
    expect(flyingScore?.dataset.scorePhase).toBe("adjusted");
    expect(flyingScore?.textContent).toContain("89");
    expect(flyingScore?.textContent).not.toContain("Flew");
    expect(
      flyingScore?.querySelector('[title="Over 100 — reset from 107 to 89 pts"]'),
    ).not.toBeNull();
    expect(flyingScore?.querySelector("[data-flying-icon]")?.classList.contains("size-4")).toBe(
      true,
    );
    expect(
      flyingScore?.querySelector("[data-flying-icon]")?.classList.contains("flying-score-plane"),
    ).toBe(true);
    expect(
      flyingScore
        ?.querySelector("[data-flying-icon]")
        ?.parentElement?.classList.contains("right-[calc(100%+0.25rem)]"),
    ).toBe(true);
    expect(flyingScore?.querySelector("[data-score-total]")?.classList.contains("relative")).toBe(
      true,
    );
    expect(flyingScore?.querySelector("[data-flying-ring]")).toBeNull();
    expect(flyingScore?.querySelector("[data-flying-value]")?.classList.contains("size-9")).toBe(
      false,
    );
    expect(
      flyingScore?.querySelector("[data-score-value-slot]")?.classList.contains("w-[3ch]"),
    ).toBe(true);
    expect(
      flyingScore?.querySelector("[data-score-value-slot]")?.classList.contains("text-right"),
    ).toBe(true);
    expect(
      flyingScore?.parentElement
        ?.querySelector("[data-round-value-slot]")
        ?.classList.contains("w-[4ch]"),
    ).toBe(true);

    await act(async () => vi.advanceTimersByTime(500));
    expect(
      [...view.container.querySelectorAll('[data-slot="result-row"]')].map((row) =>
        row.getAttribute("data-player-id"),
      ),
    ).toEqual(["flying", "winner"]);
    expect(
      view.container
        .querySelector('[data-player-id="flying"]')
        ?.getAttribute("data-rankings-reordered"),
    ).toBe("true");
  });

  it("animates a plane for each final score above 100 without resetting the totals", async () => {
    const roster = [...players, { ...players[1]!, playerId: "third", name: "Casey", seat: 2 }];
    const finalGame = {
      ...game,
      players: [
        { ...game.players[0]!, totalPoints: 100, unadjustedTotalPoints: 100 },
        { ...game.players[1]!, totalPoints: 109, unadjustedTotalPoints: 109, pointsGained: 83 },
        {
          ...game.players[1]!,
          playerId: "third",
          totalPoints: 140,
          unadjustedTotalPoints: 140,
          pointsGained: 85,
        },
      ],
    };
    const view = render(
      <GameResultsView
        room={{ ...room, phase: "game_over", players: roster }}
        game={finalGame}
        players={roster}
        playerId="winner"
        dealChoice={{ pendingDealChoice: null, dealChooserName: null, isDealChooser: false }}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );

    fireEvent.click(view.getByRole("button", { name: "Final scores" }));
    const planes = () => view.container.querySelectorAll(".flying-score-plane");
    await act(async () => vi.advanceTimersByTime(1_320));
    expect(planes()).toHaveLength(0);
    await act(async () => vi.advanceTimersByTime(180));
    expect(planes()).toHaveLength(1);
    expect(planes()[0]?.closest("td")?.textContent).toBe("109");
    await act(async () => vi.advanceTimersByTime(1_000));
    expect([...planes()].map((plane) => plane.closest("td")?.textContent)).toEqual(["109", "140"]);
    expect(view.container.querySelector('[title*="reset from"]')).toBeNull();
  });

  it("starts the score reveal after skipping the winner takeover", async () => {
    const onBackToLobby = vi.fn();
    const view = render(
      <GameResultsView
        room={{ ...room, phase: "game_over" }}
        game={game}
        players={players}
        playerId="winner"
        dealChoice={{
          pendingDealChoice: null,
          dealChooserName: null,
          isDealChooser: false,
        }}
        onBackToLobby={onBackToLobby}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );

    expect(document.querySelector('[data-slot="game-winner-takeover"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    expect(fireStreamingCelebrationConfettiMock).toHaveBeenCalledWith({
      durationMs: 3_200,
      delayMs: 260,
    });
    expect(fireCelebrationConfettiMock).not.toHaveBeenCalled();

    const flyingScore = view.container.querySelector<HTMLElement>('[data-flying="true"]');
    expect(flyingScore?.dataset.scorePhase).toBe("previous");
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(flyingScore?.dataset.scorePhase).toBe("previous");

    fireEvent.click(view.getByRole("button", { name: "Final scores" }));
    await act(async () => vi.advanceTimersByTime(699));
    expect(flyingScore?.dataset.scorePhase).toBe("previous");
    await act(async () => vi.advanceTimersByTime(1));
    expect(flyingScore?.dataset.scorePhase).toBe("counting");

    fireEvent.click(view.getByRole("button", { name: "Back to lobby" }));

    expect(onBackToLobby).toHaveBeenCalledOnce();
  });

  it("starts the score reveal after the winner takeover finishes", async () => {
    const view = render(
      <GameResultsView
        room={{ ...room, phase: "game_over" }}
        game={game}
        players={players}
        playerId="winner"
        dealChoice={{
          pendingDealChoice: null,
          dealChooserName: null,
          isDealChooser: false,
        }}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );

    const flyingScore = view.container.querySelector<HTMLElement>('[data-flying="true"]');
    await act(async () => vi.advanceTimersByTime(4_599));
    expect(flyingScore?.dataset.scorePhase).toBe("previous");

    await act(async () => vi.advanceTimersByTime(1));
    expect(flyingScore?.dataset.scorePhase).toBe("previous");
    await act(async () => vi.advanceTimersByTime(699));
    expect(flyingScore?.dataset.scorePhase).toBe("previous");
    await act(async () => vi.advanceTimersByTime(1));
    expect(flyingScore?.dataset.scorePhase).toBe("counting");
  });

  it("does not show the lobby action after a completed round", () => {
    const view = render(
      <GameResultsView
        room={room}
        game={game}
        players={players}
        playerId="winner"
        dealChoice={{
          pendingDealChoice: null,
          dealChooserName: null,
          isDealChooser: false,
        }}
        onBackToLobby={vi.fn()}
        onChooseDealing={() => {}}
        onSendEmote={() => {}}
      />,
    );

    expect(view.queryByRole("button", { name: "Back to lobby" })).toBeNull();
    expect(view.getByRole("button", { name: "Start next round" })).not.toBeNull();
  });

  it("does not replay settled scores when the deck-cut choice appears", async () => {
    const baseProps = {
      room,
      game,
      players,
      playerId: "flying",
      onChooseDealing: vi.fn(),
      onSendEmote: vi.fn(),
    };
    const view = render(
      <GameResultsView
        {...baseProps}
        dealChoice={{
          pendingDealChoice: null,
          dealChooserName: null,
          isDealChooser: false,
        }}
      />,
    );

    await act(async () => vi.runAllTimers());
    expect(
      view.container.querySelector<HTMLElement>('[data-flying="true"]')?.dataset.scorePhase,
    ).toBe("adjusted");

    view.rerender(
      <GameResultsView
        {...baseProps}
        game={{ ...game, players: game.players.map((player) => ({ ...player })) }}
        players={players.map((player) => ({ ...player }))}
        dealChoice={{
          pendingDealChoice: {
            dealerIndex: 0,
            chooserIndex: 1,
            chooserPlayerId: "flying",
          },
          dealChooserName: "Blair",
          isDealChooser: true,
        }}
      />,
    );

    await act(async () => vi.advanceTimersByTime(700));
    expect(
      view.container.querySelector<HTMLElement>('[data-flying="true"]')?.dataset.scorePhase,
    ).toBe("adjusted");
  });

  it("keeps the previous scores available on a phone while the next deal is prepared", async () => {
    const media = window.matchMedia;
    window.matchMedia = (query) => ({
      media: query,
      matches: query === "(width < 48rem)",
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    try {
      const onChooseDealing = vi.fn();
      const props = {
        room,
        game,
        players,
        playerId: "flying",
        onChooseDealing,
        onSendEmote: vi.fn(),
      };
      const dealChoice = {
        pendingDealChoice: { dealerIndex: 0, chooserIndex: 1, chooserPlayerId: "flying" },
        dealChooserName: "Blair",
        isDealChooser: true,
      };
      const view = render(<GameResultsView {...props} dealChoice={dealChoice} />);
      expect(view.queryByRole("table")).toBeNull();
      fireEvent.input(view.getByLabelText("Cut size"), { target: { value: "5" } });
      fireEvent.click(view.getByRole("button", { name: "Results" }));
      await act(async () => vi.advanceTimersByTime(270));
      expect(view.getByRole("table")).toBeTruthy();
      fireEvent.click(view.getByRole("button", { name: "Close" }));
      await act(async () => vi.advanceTimersByTime(270));
      fireEvent.click(view.getByRole("button", { name: /Continue/ }));
      fireEvent.click(view.getByRole("button", { name: "Start round" }));
      expect(onChooseDealing).toHaveBeenCalledWith({ dealType: "round_robin", cutSize: 5 });
      view.rerender(
        <GameResultsView
          {...props}
          playerId="winner"
          dealChoice={{ ...dealChoice, isDealChooser: false }}
        />,
      );
      expect(view.queryByLabelText("Cut size")).toBeNull();
      expect(view.getByText(/Waiting for Blair/).textContent).toContain("Dealer: Avery");
      expect(view.getByRole("table")).toBeTruthy();
    } finally {
      if (media) window.matchMedia = media;
      else Reflect.deleteProperty(window, "matchMedia");
    }
  });
});
