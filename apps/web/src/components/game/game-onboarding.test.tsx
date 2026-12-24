// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import {
  type CardSnapshot,
  type DraftCompositionSnapshot,
  type TablePlayRequest,
} from "@compositions/protocol";
import { m } from "#/paraglide/messages.js";

const { completeOnboardingMock, fireCelebrationConfettiMock } = vi.hoisted(() => ({
  completeOnboardingMock: vi.fn(),
  fireCelebrationConfettiMock: vi.fn(),
}));

await vi.mock("#/lib/auth-client", () => ({
  authClient: {
    completeOnboarding: completeOnboardingMock,
  },
}));

await vi.mock("#/lib/confetti", () => ({
  fireCelebrationConfetti: fireCelebrationConfettiMock,
}));

type MockBoardProps = {
  onDrawFromDeck: () => void;
  guidance?: {
    stage: "orientation" | "draw" | "compose" | "discard";
    onDrawDragStateChange: (isDragging: boolean) => void;
    onDrawSettled: () => void;
    onDraftStateChange: (state: {
      hasDraftedCompositions: boolean;
      canSubmitTablePlay: boolean;
      draftCompositions: DraftCompositionSnapshot[];
      isDraggingCard: boolean;
    }) => void;
  };
  onPlayTableAndDiscard: (
    play: TablePlayRequest,
    cardIndex: number,
    card: CardSnapshot,
  ) => Promise<unknown> | void;
};

await vi.mock("#/components/game/game-board-view", () => ({
  GameBoardView: (props: MockBoardProps) => (
    <div>
      <button
        type="button"
        data-card-motion-source="deck"
        onClick={() => {
          props.onDrawFromDeck();
          props.guidance?.onDrawDragStateChange(true);
        }}
      >
        Mock start draw
      </button>
      <button
        type="button"
        onClick={() => {
          props.guidance?.onDrawDragStateChange(false);
          props.guidance?.onDrawSettled();
        }}
      >
        Mock drop draw
      </button>
      <button
        type="button"
        data-onboarding-target="table"
        onClick={() =>
          props.guidance?.onDraftStateChange({
            hasDraftedCompositions: true,
            canSubmitTablePlay: true,
            draftCompositions: [{ id: "partial-run", cards: [{ rank: 5, suit: 3 }] }],
            isDraggingCard: false,
          })
        }
      >
        Mock partial composition
      </button>
      <button
        type="button"
        onClick={() =>
          props.guidance?.onDraftStateChange({
            hasDraftedCompositions: true,
            canSubmitTablePlay: true,
            draftCompositions: [
              {
                id: "complete-run",
                cards: [
                  { rank: 5, suit: 3 },
                  { rank: 6, suit: 3 },
                  { rank: 7, suit: 3 },
                ],
              },
            ],
            isDraggingCard: true,
          })
        }
      >
        Mock hovering final card
      </button>
      <button
        type="button"
        onClick={() =>
          props.guidance?.onDraftStateChange({
            hasDraftedCompositions: true,
            canSubmitTablePlay: true,
            draftCompositions: [
              {
                id: "complete-run",
                cards: [
                  { rank: 5, suit: 3 },
                  { rank: 6, suit: 3 },
                  { rank: 7, suit: 3 },
                ],
              },
            ],
            isDraggingCard: false,
          })
        }
      >
        Mock valid composition
      </button>
      <button
        type="button"
        onClick={() => {
          const six = document.querySelector<HTMLElement>(
            '[data-onboarding-target="hand"] [data-card-rank="6"][data-card-suit="3"]',
          );
          const seven = document.querySelector<HTMLElement>(
            '[data-onboarding-target="hand"] [data-card-rank="7"][data-card-suit="3"]',
          );
          if (six) six.style.transform = "translateX(-64px)";
          if (seven) seven.style.transform = "translateX(-128px)";
        }}
      >
        Mock hand reposition
      </button>
      <div data-onboarding-target="hand">
        <div data-onboarding-target="hand-cards">
          <div data-card-rank="5" data-card-suit="3" />
          <div data-card-rank="6" data-card-suit="3" />
          <div data-card-rank="12" data-card-suit="0" />
          <div data-card-rank="7" data-card-suit="3" />
        </div>
      </div>
      <div data-onboarding-target="new-composition">Mock composition area</div>
      <button
        type="button"
        data-card-motion-source="discard"
        onClick={() =>
          void props.onPlayTableAndDiscard(
            {
              compositions: [
                {
                  cards: [
                    { rank: 5, suit: 3 },
                    { rank: 6, suit: 3 },
                    { rank: 7, suit: 3 },
                  ],
                },
              ],
              additions: [],
              reclaims: [],
            },
            0,
            { rank: 12, suit: 0 },
          )
        }
      >
        Mock discard
      </button>
    </div>
  ),
}));

const { GameOnboardingProvider, useGameOnboarding } =
  await import("#/components/game/game-onboarding-provider");

function ReplayTutorialButton() {
  const { startTutorial } = useGameOnboarding();
  return (
    <button type="button" onClick={startTutorial}>
      Replay tutorial
    </button>
  );
}

function renderTutorial(completedVersion = 0) {
  return render(
    <GameOnboardingProvider completedVersion={completedVersion} requiredVersion={1}>
      <div>Real game UI</div>
    </GameOnboardingProvider>,
  );
}

function mockRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  };
}

// These targets normally get their corner radii from the board stylesheet.
const boardStyles = document.createElement("style");
boardStyles.textContent = `
  [data-onboarding-target="table"] { border-radius: 32px }
  [data-onboarding-target="new-composition"] { border-radius: 24px }
`;
beforeEach(() => {
  document.head.append(boardStyles);
  completeOnboardingMock.mockReset();
  completeOnboardingMock.mockResolvedValue(undefined);
  fireCelebrationConfettiMock.mockReset();
  fireCelebrationConfettiMock.mockResolvedValue(undefined);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.matches('[data-card-motion-source="deck"]')) {
      return mockRect(100, 100, 60, 90);
    }
    if (this.matches('[data-onboarding-target="hand"]')) {
      return mockRect(100, 500, 600, 120);
    }
    if (this.matches('[data-onboarding-target="hand-cards"]')) {
      return mockRect(270, 510, 260, 100);
    }
    if (this.matches('[data-card-rank="5"][data-card-suit="3"]')) {
      return mockRect(270, 520, 56, 80);
    }
    if (this.matches('[data-card-rank="6"][data-card-suit="3"]')) {
      const shift = this.getAttribute("style")?.includes("-64px") ? -64 : 0;
      return mockRect(334 + shift, 520, 56, 80);
    }
    if (this.matches('[data-card-rank="7"][data-card-suit="3"]')) {
      const shift = this.getAttribute("style")?.includes("-128px") ? -128 : 0;
      return mockRect(462 + shift, 520, 56, 80);
    }
    if (this.matches('[data-card-motion-source="discard"]')) {
      return mockRect(180, 100, 60, 90);
    }
    if (this.matches('[data-onboarding-target="new-composition"]')) {
      return mockRect(350, 250, 160, 100);
    }
    if (this.matches('[data-onboarding-target="table"]')) {
      return mockRect(50, 200, 700, 250);
    }
    return mockRect(0, 0, 0, 0);
  });
});
afterEach(() => {
  boardStyles.remove();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("GameOnboardingProvider", () => {
  it("pluralizes tutorial card progress in both languages", () => {
    expect<string>(m.onboarding_cards_placed({ count: 1, total: 3 }, { locale: "en" })).toBe(
      "1 of 3 cards placed",
    );
    expect<string>(m.onboarding_cards_placed({ count: 2, total: 3 }, { locale: "en" })).toBe(
      "2 of 3 cards placed",
    );
    expect<string>(m.onboarding_cards_placed({ count: 0, total: 3 }, { locale: "lv" })).toBe(
      "Izliktas 0 no 3 kārtīm",
    );
    expect<string>(m.onboarding_cards_placed({ count: 1, total: 3 }, { locale: "lv" })).toBe(
      "Izlikta 1 no 3 kārtīm",
    );
    expect<string>(m.onboarding_cards_placed({ count: 2, total: 3 }, { locale: "lv" })).toBe(
      "Izliktas 2 no 3 kārtīm",
    );
  });

  it("opens a simplified practice coach without skip or step-count controls", async () => {
    renderTutorial();

    const dialog = await screen.findByRole("dialog", { name: "Let’s play one turn together" });
    expect(dialog).toBeTruthy();
    expect(dialog.parentElement?.parentElement?.dataset.centered).toBe("true");
    expect(dialog.parentElement?.parentElement?.dataset.tutorialStage).toBe("intro");
    expect(dialog.parentElement?.className).not.toContain("overflow");
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    expect(document.querySelector("[data-onboarding-backdrop]")?.className).toContain("z-20");
    expect(document.querySelector("[data-onboarding-backdrop]")?.className).toContain(
      "backdrop-blur-sm",
    );
    expect(screen.getByLabelText("Practice game")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Skip tutorial" })).toBeNull();
    expect(screen.queryByText("1 of 5")).toBeNull();
    const stageBadge = screen.getByText("Practice round");
    expect(stageBadge.dataset.slot).toBe("badge");
    expect(stageBadge.parentElement?.dataset.slot).toBe("card-header");
    expect(screen.getByText("Let’s play one turn together").parentElement?.dataset.slot).toBe(
      "card-content",
    );
  });

  it("lets a guest go directly to an invited table and replay practice later", async () => {
    render(
      <GameOnboardingProvider completedVersion={0} requiredVersion={1} isGuest>
        <ReplayTutorialButton />
      </GameOnboardingProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Skip practice" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(completeOnboardingMock).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Replay tutorial" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Skip practice" })).toBeNull();
  });

  it("uses each account's completion version instead of shared browser storage", async () => {
    const view = render(
      <GameOnboardingProvider key="returning-player" completedVersion={1} requiredVersion={1}>
        <div>Real game UI</div>
      </GameOnboardingProvider>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();

    view.rerender(
      <GameOnboardingProvider key="new-player" completedVersion={0} requiredVersion={1}>
        <div>Real game UI</div>
      </GameOnboardingProvider>,
    );

    expect(
      await screen.findByRole("dialog", { name: "Let’s play one turn together" }),
    ).toBeTruthy();
  });

  it("allows a completed account to replay the tutorial on demand", async () => {
    render(
      <GameOnboardingProvider completedVersion={1} requiredVersion={1}>
        <ReplayTutorialButton />
      </GameOnboardingProvider>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Replay tutorial" }));

    expect(
      await screen.findByRole("dialog", { name: "Let’s play one turn together" }),
    ).toBeTruthy();
  });

  it("skips offscreen spotlight targets until they scroll into view", async () => {
    renderTutorial();
    const start = await screen.findByRole("button", { name: "Start turn" });
    const deck = screen.getByRole("button", { name: "Mock start draw" });
    const bounds = vi.spyOn(deck, "getBoundingClientRect");
    bounds.mockReturnValue(mockRect(100, window.innerHeight + 20, 60, 90));
    fireEvent.click(start);
    fireEvent.click(await screen.findByRole("button", { name: "Got it" }));
    await screen.findByRole("dialog", { name: "Draw from the deck" });
    const cutouts = () => document.querySelectorAll("[data-onboarding-mask-cutout]");
    await waitFor(() => expect(cutouts()).toHaveLength(0));
    bounds.mockReturnValue(mockRect(100, window.innerHeight - 40, 60, 90));
    fireEvent.scroll(window);
    await waitFor(() => expect(cutouts()).toHaveLength(1));
    expect(Number(cutouts()[0]?.getAttribute("height"))).toBeGreaterThan(0);
  });

  it("keeps every action coach out of the board at the default 1024px tablet width", async () => {
    renderTutorial();

    await screen.findByRole("dialog", { name: "Let’s play one turn together" });
    fireEvent.click(screen.getByRole("button", { name: "Start turn" }));

    const orientationDialog = await screen.findByRole("dialog", {
      name: "Around the table",
    });
    expect(
      orientationDialog
        .closest("[data-tutorial-presentation]")
        ?.getAttribute("data-tutorial-presentation"),
    ).toBe("inline");
    expect(orientationDialog.getAttribute("aria-modal")).toBeNull();
    await waitFor(() =>
      expect(
        screen
          .getByText("Table")
          .closest<HTMLElement>("[data-onboarding-orientation-label]")
          ?.style.getPropertyValue("--y"),
      ).toBe("192px"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    const drawDialog = await screen.findByRole("dialog", { name: "Draw from the deck" });
    expect(
      drawDialog
        .closest("[data-tutorial-presentation]")
        ?.getAttribute("data-tutorial-presentation"),
    ).toBe("inline");

    fireEvent.click(screen.getByRole("button", { name: "Mock start draw" }));
    fireEvent.click(screen.getByRole("button", { name: "Mock drop draw" }));
    const composeDialog = await screen.findByRole("dialog", { name: "Build a spade run" });
    expect(
      composeDialog
        .closest("[data-tutorial-presentation]")
        ?.getAttribute("data-tutorial-presentation"),
    ).toBe("inline");
    expect(document.querySelector("[data-onboarding-backdrop]")?.className).toContain(
      "backdrop-blur-sm",
    );
    await waitFor(() =>
      expect(document.querySelectorAll("[data-onboarding-spotlight]")).toHaveLength(4),
    );
    const composeSpotlights = Array.from(
      document.querySelectorAll<HTMLElement>("[data-onboarding-spotlight]"),
    );
    expect(
      composeSpotlights.slice(0, 3).map((spotlight) => spotlight.style.getPropertyValue("--x")),
    ).toEqual(["265px", "329px", "457px"]);
    expect(
      composeSpotlights.slice(0, 3).map((spotlight) => spotlight.style.getPropertyValue("--width")),
    ).toEqual(["66px", "66px", "66px"]);
    const composeMask = document.querySelector("[data-onboarding-mask]");
    const composeMaskImage = document
      .querySelector<HTMLElement>("[data-onboarding-backdrop]")
      ?.style.getPropertyValue("--spotlight-mask");
    expect(composeMaskImage).toMatch(/^url\(["']?#onboarding-spotlight-mask-/);
    expect(composeMaskImage).not.toContain("data:image");

    fireEvent.click(screen.getByRole("button", { name: "Mock hand reposition" }));
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll<HTMLElement>("[data-onboarding-spotlight]"))
          .slice(0, 3)
          .map((spotlight) => spotlight.style.getPropertyValue("--x")),
      ).toEqual(["265px", "265px", "329px"]),
    );
    expect(document.querySelector("[data-onboarding-mask]")).toBe(composeMask);
    expect(
      Array.from(document.querySelectorAll("[data-onboarding-mask-cutout]"))
        .slice(0, 3)
        .map((cutout) => cutout.getAttribute("x")),
    ).toEqual(["265", "265", "329"]);
    expect(
      document
        .querySelector<HTMLElement>("[data-onboarding-backdrop]")
        ?.style.getPropertyValue("--spotlight-mask"),
    ).toBe(composeMaskImage);

    fireEvent.click(screen.getByRole("button", { name: "Mock valid composition" }));
    const discardDialog = await screen.findByRole("dialog", { name: "Discard to end your turn" });
    expect(
      discardDialog
        .closest("[data-tutorial-presentation]")
        ?.getAttribute("data-tutorial-presentation"),
    ).toBe("inline");

    fireEvent.click(screen.getByRole("button", { name: "Mock discard" }));
    expect(await screen.findByRole("dialog", { name: "Nice — you finished a turn" })).toBeTruthy();
  });

  it("advances the desktop overlay only after the player performs each board action", async () => {
    vi.stubGlobal("matchMedia", () => Object.assign(new window.EventTarget(), { matches: false }));
    renderTutorial();
    await screen.findByRole("dialog", { name: "Let’s play one turn together" });

    fireEvent.click(screen.getByRole("button", { name: "Start turn" }));
    const orientationDialog = await screen.findByRole("dialog", {
      name: "Around the table",
    });
    expect(
      orientationDialog
        .closest("[data-tutorial-presentation]")
        ?.getAttribute("data-tutorial-presentation"),
    ).toBe("overlay");
    expect(orientationDialog.parentElement?.parentElement?.style.getPropertyValue("--y")).toBe(
      "215px",
    );
    expect(orientationDialog.parentElement?.parentElement?.style.getPropertyValue("--x")).toBe(
      "351px",
    );
    expect(orientationDialog.parentElement?.parentElement?.dataset.tutorialStage).toBe(
      "orientation",
    );
    expect(screen.getByText("Your hand")).toBeTruthy();
    expect(screen.getByText("Draw & discard")).toBeTruthy();
    expect(screen.getByText("Table")).toBeTruthy();
    await waitFor(() =>
      expect(document.querySelectorAll("[data-onboarding-spotlight]")).toHaveLength(3),
    );
    expect(document.querySelectorAll("[data-onboarding-mask-cutout]")).toHaveLength(3);
    expect(
      document
        .querySelector<HTMLElement>("[data-onboarding-spotlight]")
        ?.style.getPropertyValue("--width"),
    ).toBe("270px");
    expect(
      Array.from(document.querySelectorAll<HTMLElement>("[data-onboarding-spotlight]"))
        .at(-1)
        ?.style.getPropertyValue("--width"),
    ).toBe("710px");
    expect(
      Array.from(document.querySelectorAll<HTMLElement>("[data-onboarding-spotlight]"))
        .at(-1)
        ?.style.getPropertyValue("--corner"),
    ).toBe("37px");

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    const drawDialog = await screen.findByRole("dialog", {
      name: "Draw from the deck",
    });
    expect(drawDialog.parentElement?.parentElement?.dataset.tutorialStage).toBe("draw");
    await waitFor(() =>
      expect(document.querySelectorAll("[data-onboarding-spotlight]")).toHaveLength(1),
    );
    const drawCoachLeft = drawDialog.parentElement?.parentElement?.style.getPropertyValue("--x");

    fireEvent.click(screen.getByRole("button", { name: "Mock start draw" }));
    await waitFor(() =>
      expect(document.querySelectorAll("[data-onboarding-spotlight]")).toHaveLength(2),
    );
    expect(drawDialog.parentElement?.parentElement?.style.getPropertyValue("--x")).toBe(
      drawCoachLeft,
    );
    expect(await screen.findByRole("dialog", { name: "Draw from the deck" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mock drop draw" }));
    expect(
      screen.getByRole("dialog", { name: "Draw from the deck" }).parentElement?.parentElement
        ?.dataset.tutorialStage,
    ).toBe("draw");
    const composeDialog = await screen.findByRole("dialog", { name: "Build a spade run" });
    expect(composeDialog.parentElement?.parentElement?.dataset.tutorialStage).toBe("compose");
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll<HTMLElement>("[data-onboarding-spotlight]"))
          .at(-1)
          ?.style.getPropertyValue("--corner"),
      ).toBe("29px"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Mock partial composition" }));
    expect(await screen.findByRole("dialog", { name: "Build a spade run" })).toBeTruthy();
    expect(screen.getByText("1 of 3 cards placed")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mock hovering final card" }));
    expect(await screen.findByRole("dialog", { name: "Build a spade run" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mock valid composition" }));
    expect(
      screen.getByRole("dialog", { name: "Build a spade run" }).parentElement?.parentElement
        ?.dataset.tutorialStage,
    ).toBe("compose");
    const discardDialog = await screen.findByRole("dialog", { name: "Discard to end your turn" });
    expect(discardDialog.parentElement?.parentElement?.dataset.tutorialStage).toBe("discard");

    fireEvent.click(screen.getByRole("button", { name: "Mock discard" }));
    expect(
      screen.getByRole("dialog", { name: "Discard to end your turn" }).parentElement?.parentElement
        ?.dataset.tutorialStage,
    ).toBe("discard");
    const completeDialog = await screen.findByRole("dialog", {
      name: "Nice — you finished a turn",
    });
    expect(completeDialog.parentElement?.parentElement?.dataset.tutorialStage).toBe("complete");
    expect(fireCelebrationConfettiMock).toHaveBeenCalledWith({
      count: 140,
      originY: 0.72,
      delayMs: 100,
    });

    completeOnboardingMock.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Start playing" }));

    await waitFor(() => expect(completeOnboardingMock).toHaveBeenCalledOnce());
    expect(screen.getByRole("dialog", { name: "Nice — you finished a turn" })).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Start playing" }).disabled,
      ).toBe(false),
    );

    completeOnboardingMock.mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Start playing" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(completeOnboardingMock).toHaveBeenCalledTimes(2);
  });
});
