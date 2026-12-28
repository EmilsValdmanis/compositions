import { describe, expect, it } from "bun:test";
import { buildHandEntries } from "#/game/cards/card";
import { resolveDraftViews } from "./views";

describe("resolveDraftViews", () => {
  it("surfaces staged reclaims as temporary joker hand entries", () => {
    const entries = buildHandEntries([{ rank: 8, suit: 3 }]);
    const { virtualReclaimedJokers: virtualJokers } = resolveDraftViews(
      [
        {
          type: "set",
          cards: [
            { rank: 8, suit: 0 },
            { rank: 8, suit: 2 },
            { isJoker: true },
            { rank: 8, suit: 1 },
          ],
          jokerRepresentations: {
            2: [{ rank: 8, suit: 3 }],
          },
          points: 32,
          complete: false,
        },
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          handKeys: [entries[0]!.key],
          reclaimTargets: { [entries[0]!.key]: 2 },
        },
      ],
      entries,
    );

    expect(virtualJokers).toHaveLength(1);
    expect(virtualJokers[0]?.card).toEqual({ isJoker: true });
    expect(virtualJokers[0]?.isVirtual).toBe(true);
    expect(virtualJokers[0]?.sourceIndex).toBe(-1);
    expect(virtualJokers[0]?.key).toBe("reclaimed-joker-0-2");
  });

  it("orders repeated prepend additions from lowest to highest in the preview", () => {
    const entries = buildHandEntries([
      { rank: 4, suit: 0 },
      { rank: 3, suit: 0 },
      { rank: 2, suit: 0 },
    ]);
    const { tableCompositions } = resolveDraftViews(
      [
        {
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
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          insertIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          cardInsertIndices: Object.fromEntries(entries.map((entry) => [entry.key, 0])),
        },
      ],
      entries,
    );

    expect(
      tableCompositions[0]?.draft?.additions.flatMap((addition) =>
        addition.entries.map((entry) => entry.card.rank),
      ),
    ).toEqual([2, 3, 4]);
  });

  it("keeps explicit reclaim entries out of staged additions in the preview", () => {
    const entries = buildHandEntries([
      { rank: 8, suit: 3 },
      { rank: 5, suit: 0 },
    ]);
    const { tableCompositions } = resolveDraftViews(
      [
        {
          type: "set",
          cards: [
            { rank: 8, suit: 0 },
            { rank: 8, suit: 2 },
            { isJoker: true },
            { rank: 8, suit: 1 },
          ],
          jokerRepresentations: {
            2: [{ rank: 8, suit: 3 }],
          },
          points: 32,
          complete: false,
        },
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          reclaimTargets: { [entries[0]!.key]: 2 },
        },
      ],
      entries,
    );

    expect(tableCompositions[0]?.draft?.reclaims).toHaveLength(1);
    expect(tableCompositions[0]?.draft?.reclaims[0]?.replacementEntry.key).toBe(entries[0]?.key);
    expect(
      tableCompositions[0]?.draft?.additions.flatMap((addition) =>
        addition.entries.map((entry) => entry.key),
      ),
    ).toEqual([entries[1]!.key]);
  });

  it("keeps a reclaimed joker visible when it is staged into a new composition", () => {
    const handEntries = buildHandEntries([
      { rank: 10, suit: 2 },
      { rank: 11, suit: 2 },
      { rank: 12, suit: 2 },
    ]);

    const resolved = resolveDraftViews(
      [
        {
          type: "run",
          cards: [{ rank: 8, suit: 0 }, { isJoker: true }, { rank: 10, suit: 0 }],
          jokerRepresentations: {
            1: [{ rank: 9, suit: 0 }],
          },
          points: 27,
          complete: false,
        },
      ],
      [
        {
          id: "draft-reclaim",
          tableIndex: 0,
          handKeys: ["9-0-1"],
          reclaimTargets: { "9-0-1": 1 },
        },
        {
          id: "draft-new",
          tableIndex: null,
          handKeys: [...handEntries.map((entry) => entry.key), "reclaimed-joker-0-1"],
        },
      ],
      [{ key: "9-0-1", card: { rank: 9, suit: 0 }, sourceIndex: 0 }, ...handEntries],
    );

    expect(resolved.virtualReclaimedJokers).toHaveLength(1);
    expect(resolved.draftCompositions[1]?.handKeys).toContain("reclaimed-joker-0-1");
    expect(resolved.allEntryByKey.has("reclaimed-joker-0-1")).toBe(true);
  });
});
