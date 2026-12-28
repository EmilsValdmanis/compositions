// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "bun:test";
import { m } from "#/paraglide/messages.js";

await vi.mock("motion/react", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: {
    div: ({
      children,
      layout,
      initial: _initial,
      animate: _animate,
      exit: _exit,
      transition: _transition,
      ...props
    }: React.HTMLAttributes<HTMLDivElement> & {
      layout?: string | boolean;
      initial?: unknown;
      animate?: unknown;
      exit?: unknown;
      transition?: unknown;
    }) => (
      <div data-motion-layout={layout ? String(layout) : "false"} {...props}>
        {children}
      </div>
    ),
  },
}));

const { CompositionRow } = await import("./composition-row");

afterEach(cleanup);

it("announces table joker possibilities without changing the printed card or tooltip", () => {
  const view = render(
    <CompositionRow
      index={0}
      players={[]}
      composition={{
        type: "set",
        cards: [{ rank: 7, suit: 0 }, { isJoker: true }, { rank: 7, suit: 1 }],
        jokerRepresentations: {
          1: [
            { rank: 7, suit: 2 },
            { rank: 7, suit: 3 },
          ],
        },
        points: 21,
        complete: false,
      }}
    />,
  );
  const joker = view.getByRole("img", { name: "Joker representing 7 of Clubs or 7 of Spades" });
  expect(joker.title).toBe("Joker");
});

it("shows one player caption below a run with two adjacent additions", () => {
  const added = { kind: "addition", playerId: "p1" };
  const view = render(
    <CompositionRow
      index={0}
      composition={{
        type: "run",
        cards: [6, 7, 8, 9, 10].map((rank) => ({ rank, suit: 3 })),
        points: 40,
        complete: false,
      }}
      players={[
        {
          playerId: "p1",
          name: "Casey",
          connected: true,
          seat: 0,
          isHost: false,
          canReconnect: true,
        },
      ]}
      activity={{ cardActivities: { 3: added, 4: added } }}
    />,
  );
  expect(view.container.querySelectorAll('[data-highlight="addition"]')).toHaveLength(2);
  const caption = view.getByText(m.activity_add()).closest('[data-composition-label="activity"]');
  expect(caption?.parentElement).toBe(view.container.querySelector(".composition-row"));
  expect(caption?.querySelectorAll('[data-slot="avatar"]')).toHaveLength(1);
});

describe("CompositionRow placement motion", () => {
  it("does not layout-animate settled cards past a newly placed end card", () => {
    const view = render(
      <>
        <CompositionRow
          composition={{
            type: "run",
            cards: [
              { rank: 1, suit: 1 },
              { rank: 2, suit: 1 },
            ],
            points: 3,
            complete: false,
          }}
          index={0}
          draft={{
            additions: [
              {
                insertIndex: 2,
                entries: [{ key: "3-1-1", card: { rank: 3, suit: 1 }, sourceIndex: 0 }],
              },
            ],
            reclaims: [],
          }}
          players={[]}
        />
      </>,
    );

    const settledTwo = view.container.querySelector<HTMLElement>(
      '[data-composition-card-wrap][data-card-rank="2"]',
    );

    expect(settledTwo).toBeTruthy();
    expect(settledTwo?.getAttribute("data-motion-layout")).toBeNull();
  });

  it("leaves interactive card movement to the drag controller", () => {
    const view = render(
      <>
        <CompositionRow
          composition={{
            type: "run",
            cards: [
              { rank: 1, suit: 1 },
              { rank: 2, suit: 1 },
            ],
            points: 3,
            complete: false,
          }}
          index={0}
          draft={{
            additions: [
              {
                insertIndex: 2,
                entries: [{ key: "3-1-1", card: { rank: 3, suit: 1 }, sourceIndex: 0 }],
              },
            ],
            reclaims: [],
          }}
          players={[]}
        />
      </>,
    );

    const actingPlayersCard = view.container.querySelector<HTMLElement>(
      '[data-composition-card-wrap][data-card-rank="3"]',
    );

    expect(actingPlayersCard?.getAttribute("data-motion-layout")).toBeNull();
  });

  it("keeps explanatory placement motion for viewing players", () => {
    const view = render(
      <>
        <CompositionRow
          composition={{
            type: "run",
            cards: [
              { rank: 1, suit: 1 },
              { rank: 2, suit: 1 },
            ],
            points: 3,
            complete: false,
          }}
          index={0}
          draft={{
            additions: [
              {
                insertIndex: 2,
                entries: [{ key: "3-1-1", card: { rank: 3, suit: 1 }, sourceIndex: 0 }],
              },
            ],
            reclaims: [],
          }}
          players={[]}
          stagedEntriesInteractive={false}
          animateStagedEntries
        />
      </>,
    );

    const viewingPlayersCard = view.container.querySelector<HTMLElement>(
      '[data-spectator-card-motion="addition"]',
    );

    expect(viewingPlayersCard?.getAttribute("data-motion-layout")).toBe("position");
  });
});
