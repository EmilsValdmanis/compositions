// @vitest-environment jsdom

import "#/test/popovers";
import { applyUtilityStyles } from "#/test/utility-styles";
import type * as React from "react";
import { type CompletedGameSnapshot } from "#/realtime/game-lobby-state";
import { type GameSnapshot, type PlayerSnapshot, type RoomSnapshot } from "@compositions/protocol";

const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { afterEach, describe, expect, it, vi } = await import("bun:test");

const { GameLobbyView } = await import("./lobby-view");

const players: PlayerSnapshot[] = [
  {
    playerId: "player-1",
    name: "Avery",
    connected: true,
    seat: 0,
    isHost: true,
    canReconnect: false,
  },
  {
    playerId: "player-2",
    name: "Blake",
    connected: true,
    seat: 1,
    isHost: false,
    canReconnect: false,
  },
  {
    playerId: "player-3",
    name: "Casey",
    connected: true,
    seat: 2,
    isHost: false,
    canReconnect: false,
  },
];

function makeRoom(overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: "ABCD12",
    phase: "lobby",
    hostPlayerId: "player-1",
    players,
    ...overrides,
  };
}

function renderLobby(overrides: Partial<React.ComponentProps<typeof GameLobbyView>> = {}) {
  const props: React.ComponentProps<typeof GameLobbyView> = {
    room: null,
    game: null as GameSnapshot | null,
    completedGame: null as CompletedGameSnapshot | null,
    players: [],
    roomCode: "",
    roomActions: {
      canCreateRoom: true,
      canJoinRoom: true,
      canLeaveRoom: false,
      canStartGame: false,
    },
    dealChoice: {
      pendingDealChoice: null,
      dealChooserName: null,
      isDealChooser: false,
    },
    onRoomCodeChange: vi.fn(),
    onCreateRoom: vi.fn(),
    onJoinRoom: vi.fn(),
    onStartGame: vi.fn(),
    onChooseDealing: vi.fn(),
    onLeaveRoom: vi.fn(),
    onSendEmote: vi.fn(),
    ...overrides,
  };

  return {
    props,
    ...render(<GameLobbyView {...props} />),
  };
}

afterEach(cleanup);

describe("GameLobbyView", () => {
  it("supports the create and join lobby flow", () => {
    const onCreateRoom = vi.fn();
    const onJoinRoom = vi.fn();
    const onRoomCodeChange = vi.fn();

    const view = renderLobby({
      roomCode: "ROOM42",
      onCreateRoom,
      onJoinRoom,
      onRoomCodeChange,
    });

    expect(view.queryByText("Players")).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Create room" }));
    fireEvent.input(view.getByPlaceholderText("Room code"), {
      target: { value: "game7" },
    });
    fireEvent.click(view.getByRole("button", { name: "Join" }));

    expect(onCreateRoom).toHaveBeenCalledTimes(1);
    expect(onRoomCodeChange).toHaveBeenCalledWith("GAME7");
    expect(onJoinRoom).toHaveBeenCalledWith("ROOM42");
  });

  it("submits a complete room code from the form and keeps partial codes disabled", () => {
    const onJoinRoom = vi.fn();
    const view = renderLobby({ roomCode: "ABCDE", onJoinRoom });

    const joinButton = view.getByRole("button", { name: "Join" }) as HTMLButtonElement;
    expect(joinButton.disabled).toBe(true);

    view.rerender(<GameLobbyView {...view.props} roomCode="ABCDEF" onJoinRoom={onJoinRoom} />);

    const completeJoinButton = view.getByRole("button", { name: "Join" }) as HTMLButtonElement;
    expect(completeJoinButton.disabled).toBe(false);
    const roomCodeInput = view.getByPlaceholderText("Room code");
    fireEvent.submit(roomCodeInput.closest("form")!);

    expect(onJoinRoom).toHaveBeenCalledWith("ABCDEF");
  });

  it("renders room state and non-chooser deal status", () => {
    const view = renderLobby({
      room: makeRoom({
        pendingDealChoice: {
          dealerIndex: 0,
          chooserIndex: 2,
          chooserPlayerId: "player-3",
        },
      }),
      players,
      roomActions: {
        canCreateRoom: false,
        canJoinRoom: false,
        canLeaveRoom: true,
        canStartGame: false,
      },
      dealChoice: {
        pendingDealChoice: {
          dealerIndex: 0,
          chooserIndex: 2,
          chooserPlayerId: "player-3",
        },
        dealChooserName: "Casey",
        isDealChooser: false,
      },
    });

    expect(view.getByText("ABCD12")).toBeTruthy();
    expect(view.getByText("Avery")).toBeTruthy();
    expect(view.getByText(/Waiting for/).textContent).toContain("Casey");
    expect(view.getByText("Dealer: Avery")).toBeTruthy();
  });

  it("renders player emotes and sends picker selections", async () => {
    const onSendEmote = vi.fn();
    const playersWithEmote: PlayerSnapshot[] = players.map((player) =>
      player.playerId === "player-1"
        ? {
            ...player,
            activeEmote: {
              id: "emote-1",
              emoji: "🔥",
              expiresAt: new Date(Date.now() + 4000).toISOString(),
            },
          }
        : player,
    );

    const view = renderLobby({
      room: makeRoom({ players: playersWithEmote }),
      players: playersWithEmote,
      roomActions: {
        canCreateRoom: false,
        canJoinRoom: false,
        canLeaveRoom: true,
        canStartGame: true,
      },
      onSendEmote,
    });

    expect(view.getByLabelText("Player emote").textContent).toBe("Avery 🔥");

    const picker = view.getByRole("button", { name: "Open emotes" });
    expect(picker.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(picker.textContent).toBe("");
    fireEvent.click(picker);
    await act(async () => fireEvent.click(view.getByRole("button", { name: "Send 👍" })));

    expect(onSendEmote).toHaveBeenCalledWith("👍");
    expect(picker.getAttribute("aria-expanded")).toBe("false");
  });

  it("lets the host select a quick game before starting", () => {
    const onGameModeChange = vi.fn();
    const view = renderLobby({
      room: makeRoom(),
      players,
      currentPlayerId: "player-1",
      gameMode: "full",
      roomActions: {
        canCreateRoom: false,
        canJoinRoom: false,
        canLeaveRoom: true,
        canStartGame: true,
        canSelectGameMode: true,
      },
      onGameModeChange,
    });

    fireEvent.click(view.getByRole("button", { name: "Quick" }));

    expect(onGameModeChange).toHaveBeenCalledWith("quick");
  });

  it("hides game setup controls from non-hosts", () => {
    const view = renderLobby({
      room: makeRoom(),
      players,
      currentPlayerId: "player-2",
      roomActions: {
        canCreateRoom: false,
        canJoinRoom: false,
        canLeaveRoom: true,
        canStartGame: false,
        canSelectGameMode: false,
      },
    });

    expect(view.queryByRole("group", { name: "Game mode" })).toBeNull();
    expect(view.getByText("Ranked")).toBeTruthy();
    view.rerender(<GameLobbyView {...view.props} gameMode="quick" />);
    expect(view.getByText("Quick")).toBeTruthy();
    expect(view.queryByRole("button", { name: "Start game" })).toBeNull();
    expect(view.getByRole("button", { name: "Leave room" })).toBeTruthy();
  });

  it("keeps the chooser on the deal step when an emote updates the players", () => {
    const pendingDealChoice = {
      dealerIndex: 0,
      chooserIndex: 2,
      chooserPlayerId: "player-3",
    };
    const view = renderLobby({
      room: makeRoom({ pendingDealChoice }),
      players,
      roomActions: {
        canCreateRoom: false,
        canJoinRoom: false,
        canLeaveRoom: true,
        canStartGame: false,
      },
      dealChoice: {
        pendingDealChoice,
        dealChooserName: "Casey",
        isDealChooser: true,
      },
    });

    fireEvent.click(view.getByRole("button", { name: /Continue/ }));
    expect(view.getByRole("button", { name: "Start round" })).toBeTruthy();

    const playersWithEmote = players.map((player) =>
      player.playerId === "player-1"
        ? {
            ...player,
            activeEmote: {
              id: "emote-2",
              emoji: "👏",
              expiresAt: new Date(Date.now() + 4000).toISOString(),
            },
          }
        : player,
    );
    view.rerender(
      <GameLobbyView
        {...view.props}
        room={makeRoom({ players: playersWithEmote, pendingDealChoice })}
        players={playersWithEmote}
      />,
    );

    expect(view.getByRole("button", { name: "Start round" })).toBeTruthy();
    expect(view.queryByRole("button", { name: /Continue/ })).toBeNull();
  });

  it("limits the cut to twelve cards and includes all eight seats in a custom deal", () => {
    const full = Array.from({ length: 8 }, (_, seat) => ({
      ...players[0]!,
      playerId: String(seat),
      name: "Player " + seat,
      seat,
      isHost: seat === 0,
    }));
    const pendingDealChoice = { dealerIndex: 6, chooserIndex: 5, chooserPlayerId: "5" };
    const view = renderLobby({
      room: makeRoom({ players: full, hostPlayerId: "0", pendingDealChoice }),
      players: full,
      dealChoice: { pendingDealChoice, dealChooserName: "Player 5", isDealChooser: true },
    });
    const cut = view.getByRole("slider", { name: "Cut size" });
    expect(cut.getAttribute("max")).toBe("12");
    fireEvent.input(cut, { target: { value: "12" } });
    fireEvent.click(view.getByRole("button", { name: /Continue/ }));
    fireEvent.click(view.getByRole("button", { name: "Custom order" }));
    expect(view.getAllByRole("option")).toHaveLength(8);
    fireEvent.click(view.getByRole("button", { name: "Start round" }));
    expect(view.props.onChooseDealing).toHaveBeenCalledWith({
      dealType: "tap",
      cutSize: 12,
      order: [7, 0, 1, 2, 3, 4, 5, 6],
    });
  });

  it("submits cut size and tapped player order choices", () => {
    const onChooseDealing = vi.fn();
    const pendingDealChoice = {
      dealerIndex: 0,
      chooserIndex: 2,
      chooserPlayerId: "player-3",
    };

    const view = render(
      <GameLobbyView
        room={makeRoom({ pendingDealChoice })}
        game={null}
        completedGame={null}
        players={players}
        roomCode=""
        roomActions={{
          canCreateRoom: false,
          canJoinRoom: false,
          canLeaveRoom: true,
          canStartGame: false,
        }}
        dealChoice={{
          pendingDealChoice,
          dealChooserName: "Casey",
          isDealChooser: true,
        }}
        onRoomCodeChange={vi.fn()}
        onCreateRoom={vi.fn()}
        onJoinRoom={vi.fn()}
        onStartGame={vi.fn()}
        onChooseDealing={onChooseDealing}
        onLeaveRoom={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );
    const { rerender } = view;

    const slider = view.getByRole("slider", { name: "Cut size" });
    expect(slider.closest('[data-slot="slider-track"]')).toBeNull();
    fireEvent.input(slider, { target: { value: "7" } });
    expect(
      view.container.querySelector('[data-deck-pile="lifted"]')?.getAttribute("data-card-count"),
    ).toBe("7");
    expect(
      view.container.querySelector('[data-deck-pile="remaining"]')?.getAttribute("data-card-count"),
    ).toBe("101");
    expect(view.container.querySelectorAll('[data-deck-card-pile="lifted"]')).toHaveLength(1);
    expect(view.container.querySelectorAll('[data-deck-card-pile="remaining"]')).toHaveLength(17);
    fireEvent.click(view.getByRole("button", { name: /Continue/ }));
    fireEvent.click(view.getByRole("button", { name: "Start round" }));

    expect(onChooseDealing).toHaveBeenLastCalledWith({
      dealType: "round_robin",
      cutSize: 7,
    });

    rerender(
      <GameLobbyView
        room={makeRoom({ pendingDealChoice })}
        game={null}
        completedGame={null}
        players={players}
        roomCode=""
        roomActions={{
          canCreateRoom: false,
          canJoinRoom: false,
          canLeaveRoom: true,
          canStartGame: false,
        }}
        dealChoice={{
          pendingDealChoice,
          dealChooserName: "Casey",
          isDealChooser: true,
        }}
        onRoomCodeChange={vi.fn()}
        onCreateRoom={vi.fn()}
        onJoinRoom={vi.fn()}
        onStartGame={vi.fn()}
        onChooseDealing={onChooseDealing}
        onLeaveRoom={vi.fn()}
        onSendEmote={vi.fn()}
      />,
    );

    fireEvent.click(view.getByRole("button", { name: "Back" }));
    fireEvent.input(view.getByLabelText("Cut size"), { target: { value: "4" } });
    fireEvent.click(view.getByRole("button", { name: /Continue/ }));
    fireEvent.click(view.getByRole("button", { name: "Custom order" }));
    const blake = view.getByRole("option", { name: "Blake" });
    blake.focus();
    for (const key of [" ", "ArrowDown", "Escape"]) {
      fireEvent.keyDown(blake, { key });
    }
    expect(view.getAllByRole("option")[0]).toBe(blake);
    for (const key of [" ", "End", " "]) {
      fireEvent.keyDown(blake, { key });
    }
    expect(view.getAllByRole("option")[2]).toBe(blake);
    fireEvent.click(view.getByRole("button", { name: "Start round" }));

    expect(onChooseDealing).toHaveBeenLastCalledWith({
      dealType: "tap",
      cutSize: 4,
      order: [2, 0, 1],
    });
  });
});

const guestPlayers = players.map((player, i) => (i === 1 ? { ...player, isGuest: true } : player));

it("keeps the player name bolder than its guest label", async () => {
  const view = renderLobby({ room: makeRoom({ players: guestPlayers }), players: guestPlayers });
  const name = view.getByText("Blake");
  const label = view.getByText("Guest");
  await applyUtilityStyles(view.getByTitle("Blake"), name, label);
  expect(Number(getComputedStyle(name).fontWeight)).toBeGreaterThan(
    Number(getComputedStyle(label).fontWeight),
  );
});

it("disables ranked games in guest rooms and keeps the Quick action available", () => {
  const onGameModeChange = vi.fn();
  const view = renderLobby({
    onGameModeChange,
    room: makeRoom({ players: guestPlayers }),
    players: guestPlayers,
    currentPlayerId: "player-1",
    roomActions: {
      canCreateRoom: false,
      canJoinRoom: false,
      canLeaveRoom: true,
      canStartGame: true,
      canSelectGameMode: true,
    },
  });
  expect(view.getByText("Guest")).toBeTruthy();
  expect(view.getByText(/Tables with guests/)).toBeTruthy();
  const ranked = view.getByRole("button", { name: "Ranked" });
  expect(ranked.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(ranked);
  expect(onGameModeChange).not.toHaveBeenCalled();
  expect(view.getByRole("button", { name: "Quick" }).getAttribute("aria-pressed")).toBe("true");
  expect((view.getByRole("button", { name: "Start game" }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});

it("shares the localized invite directly, leaves cancellation alone and keeps the copy options", async () => {
  const { roomShareUrl } = await import("#/lib/room-code");
  const previous = Object.getOwnPropertyDescriptor(navigator, "share");
  const share = vi.fn(async () => {
    throw new DOMException("Canceled", "AbortError");
  });
  Object.defineProperty(navigator, "share", { value: share, configurable: true });
  try {
    const view = renderLobby({ room: makeRoom(), players, currentPlayerId: "player-1" });
    await act(async () => fireEvent.click(view.getByRole("button", { name: "Share" })));
    expect(share).toHaveBeenCalledWith({ title: "Compositions", url: roomShareUrl("ABCD12") });
    expect(view.queryByRole("menu")).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "More sharing options" }));
    expect(await view.findByRole("menuitem", { name: "Copy link" })).toBeTruthy();
  } finally {
    if (previous) Object.defineProperty(navigator, "share", previous);
    else Reflect.deleteProperty(navigator, "share");
  }
});

it("encodes the same localized home link in the QR code without forwarding private URL data", async () => {
  const { roomShareUrl } = await import("#/lib/room-code");
  const { default: encoder } = await import("qrcode-generator");
  const before = location.href;
  const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  history.replaceState(null, "", "/en/dev-ui?view=lobby&secret=abc#section");
  try {
    const view = renderLobby({ room: makeRoom(), players, currentPlayerId: "player-1" });
    fireEvent.click(view.getByRole("button", { name: "Share" }));
    fireEvent.click(await view.findByRole("menuitem", { name: "Show QR code" }));
    const qr = await view.findByRole("img", { name: "QR code for room ABCD12" });
    const url = new URL(roomShareUrl("ABCD12"));
    expect(url.origin).toBe(location.origin);
    expect(url.pathname).toBe("/en");
    expect(url.search).toBe("?room=ABCD12");
    expect(url.hash).toBe("");
    const expected = encoder(0, "M");
    expected.addData(url.href);
    expected.make();
    const n = expected.getModuleCount();
    expect(qr.getAttribute("viewBox")).toBe(`-4 -4 ${n + 8} ${n + 8}`);
    const matrix = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
    const path = qr.querySelector("path")!.getAttribute("d")!;
    for (const run of path.matchAll(/M(\d+) (\d+)h(\d+)v1H\d+z/g)) {
      const [x, y, length] = run.slice(1).map(Number) as [number, number, number];
      matrix[y]!.fill(true, x, x + length);
    }
    expect(matrix).toEqual(
      Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => expected.isDark(i, j)),
      ),
    );
    fireEvent.click(view.getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(url.href);
  } finally {
    if (previous) Object.defineProperty(navigator, "clipboard", previous);
    else Reflect.deleteProperty(navigator, "clipboard");
    history.replaceState(null, "", before);
  }
});

it("shares the active language even if the current address is a deep link", async () => {
  const { roomShareUrl } = await import("#/lib/room-code");
  const { getLocale, overwriteGetLocale } = await import("#/paraglide/runtime.js");
  const current = getLocale;
  try {
    for (const locale of ["en", "lv"] as const) {
      overwriteGetLocale(() => locale);
      expect(roomShareUrl("W23Z4D")).toBe(location.origin + "/" + locale + "?room=W23Z4D");
    }
  } finally {
    overwriteGetLocale(current);
  }
});
