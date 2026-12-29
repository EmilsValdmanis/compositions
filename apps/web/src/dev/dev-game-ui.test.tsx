// @vitest-environment jsdom
import { type ComponentProps } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "bun:test";
import { type GameBoardView } from "#/game/board/board-view";

let board: ComponentProps<typeof GameBoardView>;
await vi.mock("#/game/board/board-view", () => ({
  GameBoardView: (props: ComponentProps<typeof GameBoardView>) => {
    board = props;
    return null;
  },
}));
const { DevGameUi } = await import("./dev-game-ui");
afterEach(cleanup);

it("discards the selected card by value when its hand index is stale", async () => {
  render(<DevGameUi />);
  const hand = board!.game!.hand;
  const selected = hand.at(-1)!;
  expect(selected).not.toEqual(hand[0]);
  await act(async () => {
    await board.onDiscardCard(0, { ...selected });
  });
  expect(board!.game!.hand).toHaveLength(hand.length - 1);
  expect(board!.game!.hand[0]).toEqual(hand[0]);
  expect(board!.game!.discardPile[0]).toEqual(selected);
});

it("keeps the development hand intact when discarding with an incomplete group", async () => {
  render(<DevGameUi />);
  const game = board.game!;
  const result = await board.onPlayTableAndDiscard(
    { compositions: [{ cards: [game.hand[0]!, game.hand[2]!] }], additions: [], reclaims: [] },
    game.hand.length - 3,
    game.hand.at(-1)!,
  );
  expect(result?.ok).toBe(false);
  expect(board.game).toBe(game);
});

it("removes only the submitted cards from the development hand", async () => {
  render(<DevGameUi />);
  const hand = board!.game!.hand;
  const selected = hand.slice(0, 3).map((card) => ({ ...card }));
  await act(async () => {
    await board.onPlayTableAndDiscard(
      {
        compositions: [{ cards: selected }],
        additions: [],
        reclaims: [],
      },
      hand.length - 4,
      hand.at(-1)!,
    );
  });
  expect(board!.game!.hand).toEqual(hand.slice(3, -1));
  expect(board!.game!.discardPile[0]).toEqual(hand.at(-1)!);
  expect(board!.game!.activeCompositions.at(-1)?.cards).toEqual(selected);
});
