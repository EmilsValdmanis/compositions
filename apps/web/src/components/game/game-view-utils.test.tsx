// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "bun:test";
import {
  AddActivityLabel,
  NewActivityLabel,
  ReclaimActivityLabel,
} from "#/components/game/game-view-utils";
import { m } from "#/paraglide/messages.js";

afterEach(cleanup);

describe("activity labels", () => {
  it.each([
    [NewActivityLabel, m.activity_new()],
    [AddActivityLabel, m.activity_add()],
    [ReclaimActivityLabel, m.activity_reclaim()],
  ] as const)("shows the action icon and the acting player's seat portrait", (Label, title) => {
    const player = {
      playerId: "p1",
      seat: 3,
      name: "Martini",
      connected: true,
      isHost: false,
      canReconnect: true,
    };
    const view = render(<Label players={[player]} playerId={player.playerId} />);
    const label = view.getByText(title);

    expect(label.classList.contains("sr-only")).toBe(false);
    expect(label.parentElement?.querySelector("svg")).not.toBeNull();
    expect(view.getByRole("img", { name: player.name }).getAttribute("src")).toBe(
      "/tide/seat-3.svg",
    );

    view.rerender(<Label players={[player]} />);
    expect(view.queryByRole("img")).toBeNull();
    expect(view.getByText(title)).toBeTruthy();
  });
});
