import { draftPreviewForComposition } from "#/components/game/table-draft";
// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "bun:test";
import { GameBoardTable } from "#/components/game/game-board-table";
import { type CardSnapshot, type TurnActivitySnapshot } from "@compositions/protocol";
import type { TableCompositionView, DraftedCompositionView } from "./game-board-view-state";
import { boardTableState } from "./game-board-table-state";
import { m } from "#/paraglide/messages.js";

// jsdom does not animate the number-flow custom element.
await vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

afterEach(cleanup);

function TableFromSnapshots({
  tableCompositions,
  newCompositions,
  turnActivity,
  showDraftTotal,
  ...props
}: Omit<Parameters<typeof GameBoardTable>[0], "table"> & {
  tableCompositions: TableCompositionView[];
  newCompositions: DraftedCompositionView[];
  turnActivity?: TurnActivitySnapshot;
  showDraftTotal: boolean;
}) {
  const table = boardTableState(tableCompositions, newCompositions, turnActivity, showDraftTotal);
  return <GameBoardTable {...props} table={table} />;
}

function renderDraftTable(
  showDraftTotal: boolean,
  cards: CardSnapshot[] = [
    { rank: 3, suit: 0 },
    { rank: 4, suit: 0 },
    { rank: 5, suit: 0 },
  ],
  viewerPlayerId?: string,
) {
  return render(
    <>
      <TableFromSnapshots
        tableCompositions={[]}
        newCompositions={[]}
        players={[]}
        turnActivity={{
          playerId: "player-1",
          round: 1,
          turnNumber: 1,
          draftCompositions: [
            {
              id: "draft-new-1",
              cards,
            },
          ],
        }}
        canCompose={false}
        viewerPlayerId={viewerPlayerId}
        showDraftTotal={showDraftTotal}
      />
    </>,
  );
}

describe("GameBoardTable empty state", () => {
  it("uses the Empty component when the table has no compositions", () => {
    const view = render(
      <>
        <TableFromSnapshots
          tableCompositions={[]}
          newCompositions={[]}
          players={[]}
          canCompose={false}
          showDraftTotal={false}
        />
      </>,
    );

    expect(view.container.querySelector('[data-slot="empty"]')).toBeTruthy();
    expect(view.getByText("No compositions on the table yet.")).toBeTruthy();
  });
});

describe("GameBoardTable composition overflow", () => {
  it("keeps the start of an oversized composition reachable", () => {
    const view = render(
      <>
        <TableFromSnapshots
          tableCompositions={[
            {
              tableIndex: 0,
              key: "long-run",
              snapshot: {
                type: "run",
                cards: Array.from({ length: 13 }, (_, rank) => ({ rank: rank + 1, suit: 0 })),
                jokerRepresentations: {},
                points: 91,
                complete: false,
              },
            },
          ]}
          newCompositions={[]}
          players={[]}
          canCompose={false}
          showDraftTotal={false}
        />
      </>,
    );

    const compositionLane = view.container.querySelector('[data-slot="table-compositions"]');

    expect(compositionLane?.classList.contains("justify-center-safe")).toBe(true);
    expect(compositionLane?.classList.contains("justify-center")).toBe(false);
  });
});

describe("draftPreviewForComposition", () => {
  it("does not reserve flex gaps for empty composition edge drafts", () => {
    const view = render(
      <>
        <TableFromSnapshots
          tableCompositions={[
            {
              tableIndex: 0,
              key: "table-0",
              snapshot: {
                type: "run",
                cards: [
                  { rank: 5, suit: 0 },
                  { rank: 6, suit: 0 },
                  { rank: 7, suit: 0 },
                ],
                jokerRepresentations: {},
                points: 18,
                complete: false,
              },
            },
          ]}
          newCompositions={[]}
          players={[]}
          canCompose={false}
          showDraftTotal={false}
        />
      </>,
    );

    const edgeDraftZones = view.container.querySelectorAll(
      '[data-slot="composition-edge-draft-zone"]',
    );

    expect(edgeDraftZones).toHaveLength(2);
    expect([...edgeDraftZones].every((zone) => zone.classList.contains("contents"))).toBe(true);
  });

  it("animates additions and joker reclaims for spectators, not the acting player", () => {
    const renderPreview = (viewerPlayerId: string) =>
      render(
        <>
          <TableFromSnapshots
            tableCompositions={[
              {
                tableIndex: 0,
                key: "table-0",
                snapshot: {
                  type: "run",
                  cards: [{ rank: 12, suit: 0 }, { isJoker: true }, { rank: 1, suit: 0 }],
                  jokerRepresentations: { 1: [{ rank: 13, suit: 0 }] },
                  points: 30,
                  complete: false,
                },
              },
            ]}
            newCompositions={[]}
            players={[]}
            turnActivity={{
              playerId: "player-1",
              round: 1,
              turnNumber: 1,
              draftCompositions: [
                {
                  id: "draft-table-0",
                  tableIndex: 0,
                  insertIndex: 3,
                  cardPlacements: [
                    { reclaimJokerIndex: 1 },
                    { insertIndex: 0 },
                    { insertIndex: 0 },
                  ],
                  cards: [{ rank: 13, suit: 0 }, { isJoker: true }, { rank: 10, suit: 0 }],
                },
              ],
            }}
            canCompose={false}
            viewerPlayerId={viewerPlayerId}
            showDraftTotal={false}
          />
        </>,
      );
    const view = renderPreview("player-2");

    expect(
      [...view.container.querySelectorAll<HTMLElement>("[aria-label]")].map((card) =>
        card.getAttribute("aria-label"),
      ),
    ).toEqual(["A of Hearts", "K of Hearts", "Q of Hearts", "Joker", "10 of Hearts"]);
    expect(view.queryByText("#1")).toBeNull();
    expect(view.queryByText("30 pts")).toBeNull();
    expect(view.container.querySelectorAll('[data-spectator-card-motion="addition"]')).toHaveLength(
      2,
    );
    expect(
      view.container.querySelectorAll('[data-spectator-card-motion="joker-reclaim"]'),
    ).toHaveLength(1);
    expect(view.container.querySelectorAll('[data-highlight="addition"]')).toHaveLength(2);
    expect(view.container.querySelectorAll('[data-highlight="joker_reclaim"]')).toHaveLength(1);
    for (const text of [m.activity_add(), m.activity_reclaim()]) {
      const label = view.getByText(text);
      expect(label.closest(".composition-row")).toBeTruthy();
      expect(label.closest(".composition-card-track")).toBeNull();
    }

    view.unmount();
    const actorView = renderPreview("player-1");

    expect(actorView.container.querySelector("[data-spectator-card-motion]")).toBeNull();
  });

  it("includes the final added card in a completed composition's overlap", () => {
    const view = render(
      <>
        <TableFromSnapshots
          tableCompositions={[
            {
              tableIndex: 0,
              key: "table-0",
              snapshot: {
                type: "set",
                cards: [
                  { rank: 5, suit: 0 },
                  { rank: 5, suit: 2 },
                  { rank: 5, suit: 3 },
                ],
                points: 15,
                complete: false,
              },
            },
          ]}
          newCompositions={[]}
          players={[]}
          turnActivity={{
            playerId: "player-1",
            round: 1,
            turnNumber: 1,
            draftCompositions: [
              {
                id: "draft-table-0",
                tableIndex: 0,
                cards: [{ rank: 5, suit: 1 }],
              },
            ],
          }}
          canCompose={false}
          viewerPlayerId="player-2"
          showDraftTotal={false}
        />
      </>,
    );

    const completedComposition = view.container.querySelector(
      '[data-completed-composition="true"]',
    );
    const cardWrappers = completedComposition?.querySelectorAll("[data-composition-card-wrap]");

    expect(cardWrappers).toHaveLength(4);
    expect(
      [...(cardWrappers ?? [])].map((wrapper) =>
        wrapper.getAttribute("data-composition-card-overlap"),
      ),
    ).toEqual([null, "true", "true", "true"]);
    expect(cardWrappers?.[3]?.getAttribute("data-card-suit")).toBe("1");
  });

  it("keeps two identical jokers on their independently assigned edges", () => {
    const preview = draftPreviewForComposition(
      {
        type: "run",
        cards: [{ rank: 12, suit: 0 }, { isJoker: true }, { rank: 1, suit: 0 }],
        jokerRepresentations: { 1: [{ rank: 13, suit: 0 }] },
        points: 30,
        complete: false,
      },
      {
        id: "draft-table-0",
        tableIndex: 0,
        insertIndex: 3,
        cardPlacements: [
          { reclaimJokerIndex: 1 },
          { insertIndex: 3 },
          { insertIndex: 0 },
          { insertIndex: 0 },
        ],
        cards: [{ rank: 13, suit: 0 }, { isJoker: true }, { isJoker: true }, { rank: 10, suit: 0 }],
      },
    );

    expect(
      preview.additions.map(({ insertIndex, entries }) => ({
        insertIndex,
        cards: entries.map((entry) => entry.card),
      })),
    ).toEqual([
      { insertIndex: 3, cards: [{ isJoker: true }] },
      { insertIndex: 0, cards: [{ rank: 10, suit: 0 }, { isJoker: true }] },
    ]);
    expect(preview.reclaims[0]?.replacementEntry.card).toEqual({ rank: 13, suit: 0 });
  });

  it("shows an ambiguous set draft as one addition and one joker reclaim", () => {
    const preview = draftPreviewForComposition(
      {
        type: "set",
        cards: [{ rank: 13, suit: 0 }, { rank: 13, suit: 1 }, { isJoker: true }],
        jokerRepresentations: {
          2: [
            { rank: 13, suit: 2 },
            { rank: 13, suit: 3 },
          ],
        },
        points: 30,
        complete: false,
      },
      {
        id: "draft-table-0",
        tableIndex: 0,
        cardPlacements: [{}, { reclaimJokerIndex: 2 }],
        cards: [
          { rank: 13, suit: 2 },
          { rank: 13, suit: 3 },
        ],
      },
    );

    expect(
      preview.additions.flatMap(({ entries }) => entries.map((entry) => entry.card.suit)),
    ).toEqual([2]);
    expect(preview.reclaims).toHaveLength(1);
    expect(preview.reclaims[0]?.replacementEntry.card.suit).toBe(3);
  });
});

describe("GameBoardTable draft total", () => {
  it("shows a drafted low ace last for spectators, even with an unordered run", () => {
    const view = renderDraftTable(
      false,
      [2, 1, 3].map((rank) => ({ rank, suit: 0 })),
    );
    expect(
      Array.from(view.container.querySelectorAll("[data-composition-card-wrap]"), (el) =>
        el.getAttribute("data-card-rank"),
      ),
    ).toEqual(["3", "2", "1"]);
  });

  it("marks remote draft compositions and cards for spectator motion", () => {
    const view = renderDraftTable(false, undefined, "player-2");

    expect(
      view.container.querySelectorAll('[data-spectator-composition-motion="draft"]'),
    ).toHaveLength(1);
    expect(view.container.querySelectorAll('[data-spectator-card-motion="draft"]')).toHaveLength(3);
  });

  it("does not animate draft composition placement for the acting player", () => {
    const view = renderDraftTable(false, undefined, "player-1");

    expect(view.container.querySelector('[data-spectator-composition-motion="draft"]')).toBeNull();
    expect(view.container.querySelector('[data-spectator-card-motion="draft"]')).toBeNull();
  });

  it("shows the total before the player has opened", () => {
    const view = renderDraftTable(true);

    expect(
      [...view.container.querySelectorAll('[data-slot="badge"]')].some((badge) =>
        badge.textContent?.includes("Total"),
      ),
    ).toBe(true);
  });

  it("hides the total after the player has opened", () => {
    const view = renderDraftTable(false);

    expect(
      [...view.container.querySelectorAll('[data-slot="badge"]')].some((badge) =>
        badge.textContent?.includes("Total"),
      ),
    ).toBe(false);
  });

  it("renders question-mark points for an unresolved natural-card and joker draft", () => {
    const view = renderDraftTable(false, [{ rank: 6, suit: 0 }, { isJoker: true }]);
    const unresolvedScore = view.getByTitle("Finish a valid composition to see its point value");

    expect(unresolvedScore.textContent).toBe("?");
    expect(unresolvedScore.parentElement?.textContent).toContain("? pts");
  });

  it("renders a natural card's face value before the composition is valid", () => {
    const view = renderDraftTable(false, [{ rank: 5, suit: 0 }]);

    expect(
      [...view.container.querySelectorAll('[data-slot="badge"]')].some(
        (badge) => badge.textContent?.includes("5") && badge.textContent?.includes("pts"),
      ),
    ).toBe(true);
    expect(view.queryByTitle("Finish a valid composition to see its point value")).toBeNull();
  });

  it("counts a jack used to reclaim a joker toward the opening total", () => {
    const view = render(
      <>
        <TableFromSnapshots
          tableCompositions={[
            {
              tableIndex: 0,
              key: "table-0",
              snapshot: {
                type: "run",
                cards: [{ rank: 9, suit: 2 }, { rank: 10, suit: 2 }, { isJoker: true }],
                jokerRepresentations: { 2: [{ rank: 11, suit: 2 }] },
                points: 30,
                complete: false,
              },
            },
          ]}
          newCompositions={[]}
          players={[]}
          turnActivity={{
            playerId: "player-1",
            round: 1,
            turnNumber: 1,
            draftCompositions: [
              {
                id: "reclaim-jack",
                tableIndex: 0,
                cards: [{ rank: 11, suit: 2 }],
                cardPlacements: [{ reclaimJokerIndex: 2 }],
              },
              {
                id: "nine-points",
                cards: [
                  { rank: 4, suit: 1 },
                  { rank: 3, suit: 1 },
                  { rank: 2, suit: 1 },
                ],
              },
              {
                id: "eighteen-points",
                cards: [{ rank: 7, suit: 0 }, { isJoker: true }, { rank: 5, suit: 0 }],
              },
            ],
          }}
          canCompose={false}
          viewerPlayerId="player-1"
          showDraftTotal
        />
      </>,
    );

    const total = [...view.container.querySelectorAll('[data-slot="badge"]')].find((badge) =>
      badge.textContent?.includes("Total"),
    );
    expect(total?.textContent).toContain("37 pts");
  });
});

describe("GameBoardTable draft placement", () => {
  it("scrolls the tutorial cue and newly created compositions into view", () => {
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    const scrollIntoView = vi.fn();

    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    const renderTable = (newCompositions: DraftedCompositionView[], showCue = false) => (
      <>
        <TableFromSnapshots
          tableCompositions={[]}
          newCompositions={newCompositions}
          showNewCompositionDropCue={showCue}
          players={[]}
          canCompose
          showDraftTotal={false}
        />
      </>
    );
    const view = render(renderTable([]));
    expect(scrollIntoView).not.toHaveBeenCalled();
    view.rerender(renderTable([], true));
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "auto",
      block: "nearest",
      inline: "nearest",
    });

    view.rerender(
      renderTable([
        {
          id: "draft-1",
          handKeys: ["3-0-1"],
          tableIndex: null,
          entries: [{ key: "3-0-1", card: { rank: 3, suit: 0 }, sourceIndex: 0 }],
        },
      ]),
    );

    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });

    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });
});
