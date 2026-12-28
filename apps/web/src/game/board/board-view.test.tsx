// @vitest-environment jsdom
import type { ActionResult, CardSnapshot, TablePlayRequest } from "@compositions/protocol";
import type { ComponentProps } from "react";
import { boardDefaults, makeGame, toastInfoMock, players } from "./test/board";
import { dragEnd, dragOver, dragStart, handOrder } from "./test/gestures";

const { act, render, waitFor } = await import("@testing-library/react");
const { describe, expect, it, vi } = await import("bun:test");
const { GameBoardView } = await import("./board-view");

describe("GameBoardView discard drops", () => {
  it("shows the turn-start toast only for the active player", () => {
    const sharedProps = {
      ...boardDefaults(),
      game: makeGame([]),
    } satisfies Omit<ComponentProps<typeof GameBoardView>, "turnState">;
    const view = render(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: false,
        }}
      />,
    );

    expect(toastInfoMock).not.toHaveBeenCalled();

    view.rerender(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
      />,
    );

    expect(toastInfoMock).toHaveBeenCalledTimes(1);
    expect(toastInfoMock).toHaveBeenCalledWith("Your turn", {
      id: "your-turn:player-1:1:1",
      duration: 1_600,
    });
    expect(view.container.querySelector('[data-slot="turn-start-cue"]')).toBeNull();

    view.rerender(
      <GameBoardView
        {...sharedProps}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: true,
          isMyTurn: true,
        }}
      />,
    );

    expect(toastInfoMock).toHaveBeenCalledTimes(1);
  });

  it("commits a staged table play and discard as one action", async () => {
    const onDiscardCard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "discard_card",
      playerId: "player-1",
      ok: true,
    });
    const onPlayTableAndDiscard = vi
      .fn<
        (play: TablePlayRequest, cardIndex: number, card: CardSnapshot) => Promise<ActionResult>
      >()
      .mockResolvedValue({
        action: "play_and_discard",
        playerId: "player-1",
        ok: true,
      });

    const view = render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame([
          { rank: 1, suit: 0 },
          { rank: 13, suit: 3 },
          { rank: 12, suit: 2 },
          { rank: 11, suit: 1 },
        ])}
        onDiscardCard={onDiscardCard}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
      />,
    );

    expect(view.getByLabelText("Avery’s turn")).toBeTruthy();

    await act(async () => dragStart("1-0-1"));
    await act(async () => dragEnd("new-composition-drop-zone"));
    await act(async () => dragStart("12-2-1"));
    await act(async () => dragEnd("discard-pile"));

    await waitFor(() => expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1));
    expect(onPlayTableAndDiscard.mock.calls[0]?.[1]).toBe(1);
    expect(onPlayTableAndDiscard.mock.calls[0]?.[2]).toEqual({ rank: 12, suit: 2 });
    expect(onDiscardCard).not.toHaveBeenCalled();
  });

  it("marks an invalid composition after the combined discard is rejected", async () => {
    const onPlayTableAndDiscard = vi
      .fn<
        (play: TablePlayRequest, cardIndex: number, card: CardSnapshot) => Promise<ActionResult>
      >()
      .mockRejectedValue(new Error("not a valid composition"));
    const view = render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame([
          { rank: 5, suit: 0 },
          { rank: 7, suit: 0 },
          { rank: 8, suit: 0 },
          { rank: 2, suit: 1 },
        ])}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
      />,
    );

    for (const [handKey, target] of [
      ["5-0-1", "new-composition-drop-zone"],
      ["7-0-1", "5-0-1"],
      ["8-0-1", "5-0-1"],
    ] as const) {
      await act(async () => dragStart(handKey));
      await act(async () => dragEnd(target));
    }

    await act(async () => dragStart("2-1-1"));
    await act(async () => dragOver("7-0-1"));
    await act(async () => dragEnd("discard-pile"));

    await waitFor(() => expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1));
    expect(handOrder()).toEqual(["2-1-1"]);
    await waitFor(() =>
      expect(view.container.querySelector('[aria-invalid="true"]')).not.toBeNull(),
    );
  });

  it("keeps an unopened player’s discard staged when the server rejects a reclaim-only play", async () => {
    const onDiscardCard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "discard_card",
      playerId: "player-1",
      ok: true,
    });
    const onPlayTableAndDiscard = vi.fn<() => Promise<ActionResult>>().mockResolvedValue({
      action: "play_and_discard",
      playerId: "player-1",
      ok: false,
    });

    render(
      <GameBoardView
        {...boardDefaults()}
        game={makeGame(
          [
            { rank: 6, suit: 0 },
            { rank: 2, suit: 3 },
          ],
          {
            players: [
              {
                playerId: "player-1",
                handCount: 2,
                totalPoints: 0,
                pointsGained: 0,
                hasOpened: false,
              },
            ],
            activeCompositions: [
              {
                type: "run",
                cards: [{ rank: 5, suit: 0 }, { isJoker: true }, { rank: 7, suit: 0 }],
                jokerRepresentations: {
                  1: [{ rank: 6, suit: 0 }],
                },
                points: 18,
                complete: false,
              },
            ],
          },
        )}
        onDiscardCard={onDiscardCard}
        onPlayTableAndDiscard={onPlayTableAndDiscard}
      />,
    );

    await act(async () => dragStart("6-0-1"));
    await act(async () => dragEnd("table-composition-joker-0-1"));
    await act(async () => dragStart("2-3-1"));
    await act(async () => dragEnd("discard-pile"));

    expect(onPlayTableAndDiscard).toHaveBeenCalledTimes(1);
    expect(onDiscardCard).not.toHaveBeenCalled();
  });
});

describe("GameBoardView spectator turn drafts", () => {
  it("updates only the active player's count and stops subtracting after submission", () => {
    const run = [5, 6, 7].map((rank) => ({ rank, suit: 0 }));
    const game = makeGame([], {
      activeCompositions: [{ type: "run", cards: run, points: 18, complete: false }],
      turnActivity: {
        playerId: "player-1",
        round: 1,
        turnNumber: 1,
        draftCompositions: [
          { id: "new", cards: [0, 1, 2].map((suit) => ({ rank: 9, suit })) },
          { id: "add", tableIndex: 0, cards: [{ rank: 8, suit: 0 }] },
        ],
      },
    });
    const active = { ...game.players[0]!, handCount: 9 };
    const other = { ...active, playerId: "player-2", handCount: 7 };
    game.players = [active, other];
    const props = {
      ...boardDefaults(),
      viewerMode: "spectator",
      playerId: "",
      players: [
        ...players,
        { ...players[0]!, playerId: other.playerId, name: "Blair", seat: 1, isHost: false },
      ],
      turnState: { isMyTurn: false, canDrawDeck: false, canDrawDiscard: false, canDiscard: false },
    } satisfies Omit<ComponentProps<typeof GameBoardView>, "game">;
    const view = render(<GameBoardView {...props} game={game} />);
    expect(view.getByLabelText("5 cards").getAttribute("data-card-motion-player")).toBe(
      active.playerId,
    );
    expect(view.getByLabelText("7 cards").getAttribute("data-card-motion-player")).toBe(
      other.playerId,
    );
    view.rerender(<GameBoardView {...props} game={{ ...game, turnActivity: undefined }} />);
    expect(view.getByLabelText("9 cards")).toBeTruthy();
    view.rerender(
      <GameBoardView
        {...props}
        game={{
          ...game,
          players: [{ ...active, handCount: 5 }, other],
          turnActivity: {
            ...game.turnActivity!,
            compositionActivities: [{ tableIndex: 0, kind: "addition" }],
          },
        }}
      />,
    );
    expect(view.getByLabelText("5 cards")).toBeTruthy();
  });

  it("shows a duplicate-key joker reclaim draft as reclaim instead of add", () => {
    const view = render(
      <GameBoardView
        {...boardDefaults()}
        game={{
          ...makeGame([]),
          turn: {
            number: 1,
            playerIndex: 1,
            playerId: "player-2",
            hasDrawn: true,
            mustUseDiscardDraw: false,
          },
          activeCompositions: [
            {
              type: "run",
              cards: [
                { isJoker: true },
                { rank: 4, suit: 1 },
                { rank: 5, suit: 1 },
                { rank: 6, suit: 1 },
                { rank: 7, suit: 1 },
              ],
              jokerRepresentations: {
                0: [{ rank: 3, suit: 1 }],
              },
              points: 30,
              complete: false,
            },
          ],
          turnActivity: {
            playerId: "player-2",
            round: 1,
            turnNumber: 1,
            baselineCompositions: [
              {
                type: "run",
                cards: [
                  { isJoker: true },
                  { rank: 4, suit: 1 },
                  { rank: 5, suit: 1 },
                  { rank: 6, suit: 1 },
                  { rank: 7, suit: 1 },
                ],
                jokerRepresentations: {
                  0: [{ rank: 3, suit: 1 }],
                },
                points: 30,
                complete: false,
              },
            ],
            draftCompositions: [
              {
                id: "draft-table-0",
                tableIndex: 0,
                cards: [{ rank: 3, suit: 1 }],
                cardPlacements: [{ reclaimJokerIndex: 0 }],
              },
            ],
          },
        }}
        players={[
          ...players,
          {
            playerId: "player-2",
            name: "Blair",
            connected: true,
            seat: 1,
            isHost: false,
            canReconnect: false,
          },
        ]}
        turnState={{
          canDrawDeck: false,
          canDrawDiscard: false,
          canDiscard: false,
          isMyTurn: false,
        }}
      />,
    );

    expect(view.getByText("Reclaim")).toBeTruthy();
    expect(view.queryByText("Add")).toBeNull();
  });
});

describe("GameBoardView collection handoff", () => {
  it("settles a collection when the board has no measurable animation anchors", () => {
    const discarded = { rank: 13, suit: 0 };
    const collected = [0, 1, 2, 3].map((suit) => ({ rank: 9, suit }));
    const playing = makeGame([discarded], {
      activeCompositions: [{ type: "set", cards: collected, points: 36, complete: true }],
    });
    const roundOver = makeGame([], {
      discardPile: [discarded, ...collected, ...playing.discardPile],
      roundWinnerIndex: 0,
    });
    const onCollectionSettled = vi.fn();
    const props: Omit<ComponentProps<typeof GameBoardView>, "game"> = {
      ...boardDefaults(),
      turnState: {
        canDrawDeck: false,
        canDrawDiscard: false,
        canDiscard: false,
        isMyTurn: false,
      },
      onCollectionSettled,
    };
    const view = render(<GameBoardView game={playing} {...props} />);
    expect(onCollectionSettled).not.toHaveBeenCalled();

    view.rerender(<GameBoardView game={roundOver} {...props} />);

    expect(onCollectionSettled).toHaveBeenCalledExactlyOnceWith(roundOver);
  });
});
