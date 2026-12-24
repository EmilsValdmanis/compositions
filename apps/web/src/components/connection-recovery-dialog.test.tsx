// @vitest-environment jsdom

import "#/test/popovers";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "bun:test";

await vi.mock("#/components/game-websocket-provider", () => ({
  useGameWebSocket: vi.fn(),
}));

const { ConnectionRecoveryDialog } = await import("#/components/connection-recovery-dialog");

afterEach(cleanup);

describe("ConnectionRecoveryDialog", () => {
  it("offers a way back in when the server has stopped retrying", () => {
    const view = render(<ConnectionRecoveryDialog connectionStatus="expired" />);
    expect(screen.getByRole("dialog", { name: "Session ended" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByText(/reconnect automatically/)).toBeNull();

    view.rerender(<ConnectionRecoveryDialog connectionStatus="replaced" />);
    expect(screen.getByText(/another tab or device/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload app" })).toBeTruthy();
    expect(screen.queryByText(/reconnect automatically/)).toBeNull();
  });

  it("opens during recovery and closes after the connection is restored", async () => {
    const view = render(<ConnectionRecoveryDialog connectionStatus="connecting" />);

    expect(screen.queryByRole("dialog")).toBeNull();

    view.rerender(<ConnectionRecoveryDialog connectionStatus="disconnected" />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByText("Waiting for the game server…")).toBeNull();
    expect(
      screen.getByText(
        "Taking more than a few minutes? The server might be down — try again shortly.",
      ),
    ).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();

    await act(async () => {
      view.rerender(<ConnectionRecoveryDialog connectionStatus="connected" />);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
