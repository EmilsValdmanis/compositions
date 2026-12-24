// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { RematchButton } from "./rematch-button";

afterEach(cleanup);

it("votes only on the current match, offers cancellation and reflects votes from the server", async () => {
  const gameId = crypto.randomUUID();
  const vote = vi.fn(async (_gameId: string, _ready: boolean) => {});
  const button = (ready: string[], connected = true) => (
    <RematchButton
      offer={{ gameId, gameMode: "quick", readyPlayerIds: ready, dealerIndex: 1 }}
      playerId="me"
      connected={connected}
      total={3}
      onReady={vote}
    />
  );
  const view = render(button(["host"]));
  const action = view.getByRole("button", { name: "Rematch" });
  expect(action.textContent).toContain("1/3");
  await act(async () => fireEvent.click(action));
  expect(vote).toHaveBeenCalledWith(gameId, true);
  expect(action.getAttribute("aria-pressed")).toBe("false");
  view.rerender(button(["host", "me"]));
  expect(view.getByRole("status").textContent).toContain("2 of 3 ready");
  await act(async () => fireEvent.click(view.getByRole("button", { name: "Cancel rematch" })));
  expect(vote).toHaveBeenLastCalledWith(gameId, false);
  view.rerender(button([], false));
  expect((view.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
});
