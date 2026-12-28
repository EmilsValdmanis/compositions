import { applyHandEntryOrder } from "@compositions/game";
import { describe, expect, it } from "bun:test";
import { buildHandEntries } from "#/game/cards/card";
import {
  buildDraftCompositionSnapshot,
  validateDraftedCompositions,
  handIndexAfterSubmittedDrafts,
  buildTablePlayRequest,
  validateOpeningTablePlay,
} from "./submission";

describe("buildDraftCompositionSnapshot", () => {
  it("aligns reclaim and edge metadata with transmitted cards, including virtual jokers", () => {
    const entries = [
      { key: "13-0-1", card: { rank: 13, suit: 0 }, sourceIndex: 0 },
      {
        key: "reclaimed-joker-0-1",
        card: { isJoker: true as const },
        sourceIndex: -1,
        isVirtual: true,
      },
      { key: "10-0-1", card: { rank: 10, suit: 0 }, sourceIndex: 1 },
    ];

    const snapshot = buildDraftCompositionSnapshot({
      id: "table-0",
      tableIndex: 0,
      handKeys: entries.map((entry) => entry.key),
      entries,
      insertIndex: 3,
      cardInsertIndices: {
        "reclaimed-joker-0-1": 0,
        "10-0-1": 0,
      },
      reclaimTargets: { "13-0-1": 1 },
    });

    expect(snapshot.id).toBe("table-0");
    expect(snapshot.cards).toEqual([
      { rank: 13, suit: 0 },
      { isJoker: true },
      { rank: 10, suit: 0 },
    ]);
    expect(snapshot.cardPlacements).toEqual([
      { insertIndex: undefined, reclaimJokerIndex: 1 },
      { insertIndex: 0, reclaimJokerIndex: undefined },
      { insertIndex: 0, reclaimJokerIndex: undefined },
    ]);
  });

  it("omits aligned metadata when no card has special placement", () => {
    const entries = buildHandEntries([
      { rank: 3, suit: 0 },
      { rank: 4, suit: 0 },
      { rank: 5, suit: 0 },
    ]);

    expect(
      buildDraftCompositionSnapshot({
        id: "new-1",
        tableIndex: null,
        handKeys: entries.map((entry) => entry.key),
        entries,
      }).cardPlacements,
    ).toBeUndefined();
  });
});

describe("validateDraftedCompositions", () => {
  it("identifies every invalid new composition", () => {
    const firstEntries = buildHandEntries([
      { rank: 5, suit: 0 },
      { rank: 7, suit: 0 },
      { rank: 8, suit: 0 },
    ]);
    const secondEntries = buildHandEntries([
      { rank: 3, suit: 1 },
      { rank: 6, suit: 1 },
      { rank: 9, suit: 1 },
    ]);

    const result = validateDraftedCompositions(
      [],
      [
        {
          id: "first",
          tableIndex: null,
          handKeys: firstEntries.map((entry) => entry.key),
          entries: firstEntries,
        },
        {
          id: "second",
          tableIndex: null,
          handKeys: secondEntries.map((entry) => entry.key),
          entries: secondEntries,
        },
      ],
    );

    expect([...result.invalidCompositionIds]).toEqual(["first", "second"]);
  });

  it("marks only the addition that makes an existing composition invalid", () => {
    const entries = buildHandEntries([
      { rank: 8, suit: 0 },
      { rank: 10, suit: 0 },
    ]);
    const result = validateDraftedCompositions(
      [
        {
          type: "run",
          cards: [
            { rank: 5, suit: 0 },
            { rank: 6, suit: 0 },
            { rank: 7, suit: 0 },
          ],
          points: 18,
          complete: false,
        },
      ],
      [
        {
          id: "addition",
          tableIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          entries,
        },
      ],
    );

    expect([...result.invalidEntryKeys]).toEqual([entries[1]!.key]);
  });
});

describe("handIndexAfterSubmittedDrafts", () => {
  it("uses raw hand order after staged cards are removed from a reordered hand", () => {
    const rawEntries = buildHandEntries([
      { rank: 1, suit: 0 },
      { rank: 13, suit: 3 },
      { rank: 12, suit: 2 },
      { rank: 11, suit: 1 },
    ]);
    const visuallyReorderedEntries = applyHandEntryOrder(rawEntries, [
      rawEntries[2]!.key,
      rawEntries[0]!.key,
      rawEntries[1]!.key,
      rawEntries[3]!.key,
    ]);

    const discardIndex = handIndexAfterSubmittedDrafts(rawEntries, rawEntries[2]!.key, [
      {
        id: "draft-1",
        tableIndex: null,
        handKeys: [rawEntries[0]!.key],
        entries: [rawEntries[0]!],
      },
    ]);

    expect(visuallyReorderedEntries[0]?.key).toBe(rawEntries[2]?.key);
    expect(discardIndex).toBe(1);
  });

  it("does not return an index for a card already staged for play", () => {
    const rawEntries = buildHandEntries([
      { rank: 1, suit: 0 },
      { rank: 13, suit: 3 },
    ]);

    const discardIndex = handIndexAfterSubmittedDrafts(rawEntries, rawEntries[0]!.key, [
      {
        id: "draft-1",
        tableIndex: null,
        handKeys: [rawEntries[0]!.key],
        entries: [rawEntries[0]!],
      },
    ]);

    expect(discardIndex).toBeNull();
  });

  it("accounts for every combination of staged cards around the selected card", () => {
    const rawEntries = buildHandEntries([
      { rank: 1, suit: 0 },
      { rank: 2, suit: 0 },
      { rank: 3, suit: 0 },
      { rank: 4, suit: 0 },
      { rank: 5, suit: 0 },
    ]);
    const selected = rawEntries[2]!;

    for (let stagedMask = 0; stagedMask < 1 << rawEntries.length; stagedMask += 1) {
      if ((stagedMask & (1 << selected.sourceIndex)) !== 0) {
        continue;
      }

      const stagedEntries = rawEntries.filter(
        (entry) => (stagedMask & (1 << entry.sourceIndex)) !== 0,
      );
      const expectedIndex = rawEntries
        .filter((entry) => !stagedEntries.includes(entry))
        .findIndex((entry) => entry.key === selected.key);
      const actualIndex = handIndexAfterSubmittedDrafts(rawEntries, selected.key, [
        {
          id: "draft-1",
          tableIndex: null,
          handKeys: stagedEntries.map((entry) => entry.key),
          entries: stagedEntries,
        },
      ]);

      expect(actualIndex).toBe(expectedIndex);
    }
  });
});

describe("buildTablePlayRequest", () => {
  it("sends reclaims separately from additions", () => {
    const entries = buildHandEntries([
      { rank: 8, suit: 3 },
      { rank: 5, suit: 0 },
    ]);

    const request = buildTablePlayRequest(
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
          entries,
          reclaimTargets: { [entries[0]!.key]: 2 },
        },
      ],
    );

    expect(request.compositions).toEqual([]);
    expect(request.reclaims).toEqual([
      {
        compositionIndex: 0,
        jokerIndex: 2,
        replacementCard: { rank: 8, suit: 3 },
      },
    ]);
    expect(request.additions).toEqual([
      {
        compositionIndex: 0,
        insertIndex: 4,
        cards: [{ rank: 5, suit: 0 }],
      },
    ]);
  });

  it("preserves insert position and reuses reclaimed joker for duplicate-card cases", () => {
    const entries = buildHandEntries([
      { rank: 1, suit: 0 },
      { rank: 1, suit: 3 },
    ]);

    const request = buildTablePlayRequest(
      [
        {
          type: "run",
          cards: [{ rank: 1, suit: 0 }, { rank: 1, suit: 1 }, { isJoker: true }],
          jokerRepresentations: {
            2: [{ rank: 1, suit: 3 }],
          },
          points: 30,
          complete: false,
        },
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          insertIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          entries,
          reclaimTargets: { [entries[1]!.key]: 2 },
        },
      ],
    );

    expect(request.reclaims).toEqual([
      {
        compositionIndex: 0,
        jokerIndex: 2,
        replacementCard: { rank: 1, suit: 3 },
      },
    ]);
    expect(request.additions).toEqual([
      {
        compositionIndex: 0,
        insertIndex: 0,
        cards: [{ rank: 1, suit: 0 }],
      },
    ]);
  });

  it("adds one ace before reclaiming an ambiguous set joker with the other ace", () => {
    const entries = buildHandEntries([
      { rank: 1, suit: 2 },
      { rank: 1, suit: 3 },
    ]);

    const request = buildTablePlayRequest(
      [
        {
          type: "set",
          cards: [{ rank: 1, suit: 0 }, { rank: 1, suit: 1 }, { isJoker: true }],
          jokerRepresentations: {
            2: [
              { rank: 1, suit: 2 },
              { rank: 1, suit: 3 },
            ],
          },
          points: 30,
          complete: false,
        },
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          entries,
          reclaimTargets: { [entries[1]!.key]: 2 },
        },
      ],
    );

    expect(request.additions).toEqual([
      {
        compositionIndex: 0,
        insertIndex: 3,
        cards: [{ rank: 1, suit: 2 }],
      },
    ]);
    expect(request.reclaims).toEqual([
      {
        compositionIndex: 0,
        jokerIndex: 2,
        replacementCard: { rank: 1, suit: 3 },
      },
    ]);
  });

  it("allows a staged reclaimed joker to be used in a new composition", () => {
    const entries = buildHandEntries([
      { rank: 10, suit: 2 },
      { rank: 11, suit: 2 },
      { rank: 12, suit: 2 },
    ]);

    const request = buildTablePlayRequest(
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
          entries: [{ key: "9-0-1", card: { rank: 9, suit: 0 }, sourceIndex: 0 }],
        },
        {
          id: "draft-new",
          tableIndex: null,
          handKeys: [...entries.map((entry) => entry.key), "reclaimed-joker-0-1"],
          entries: [
            ...entries,
            {
              key: "reclaimed-joker-0-1",
              card: { isJoker: true },
              sourceIndex: -1,
              isVirtual: true,
            },
          ],
        },
      ],
    );

    expect(request.reclaims).toEqual([
      {
        compositionIndex: 0,
        jokerIndex: 1,
        replacementCard: { rank: 9, suit: 0 },
      },
    ]);
    expect(request.compositions).toEqual([
      {
        cards: [
          { rank: 10, suit: 2 },
          { rank: 11, suit: 2 },
          { rank: 12, suit: 2 },
          { isJoker: true },
        ],
      },
    ]);
  });

  it("reverses repeated prepend additions so runs stay in sequence", () => {
    const entries = buildHandEntries([
      { rank: 4, suit: 0 },
      { rank: 3, suit: 0 },
      { rank: 2, suit: 0 },
    ]);

    const request = buildTablePlayRequest(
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
          entries,
          cardInsertIndices: Object.fromEntries(entries.map((entry) => [entry.key, 0])),
        },
      ],
    );

    expect(request.additions).toEqual([
      {
        compositionIndex: 0,
        insertIndex: 0,
        cards: [
          { rank: 2, suit: 0 },
          { rank: 3, suit: 0 },
          { rank: 4, suit: 0 },
        ],
      },
    ]);
  });

  it("keeps the append index valid when the first staged card is a prepend", () => {
    const entries = buildHandEntries([
      { rank: 4, suit: 0 },
      { rank: 8, suit: 0 },
    ]);
    const request = buildTablePlayRequest(
      [
        {
          type: "run",
          cards: [
            { rank: 5, suit: 0 },
            { rank: 6, suit: 0 },
            { rank: 7, suit: 0 },
          ],
          points: 18,
          complete: false,
        },
      ],
      [
        {
          id: "draft-1",
          tableIndex: 0,
          handKeys: entries.map((entry) => entry.key),
          entries,
          cardInsertIndices: { [entries[0]!.key]: 0, [entries[1]!.key]: 3 },
        },
      ],
    );

    expect(request.additions).toEqual([
      { compositionIndex: 0, insertIndex: 3, cards: [{ rank: 8, suit: 0 }] },
      { compositionIndex: 0, insertIndex: 0, cards: [{ rank: 4, suit: 0 }] },
    ]);
  });
});

describe("validateOpeningTablePlay", () => {
  it("does not count a composition built from a reclaimed joker as the opening composition", () => {
    const entries = buildHandEntries([
      { rank: 8, suit: 2 },
      { rank: 9, suit: 2 },
    ]);

    const validation = validateOpeningTablePlay(false, [
      {
        id: "draft-reclaim",
        tableIndex: 0,
        handKeys: ["6-0-1"],
        reclaimTargets: { "6-0-1": 1 },
        entries: [{ key: "6-0-1", card: { rank: 6, suit: 0 }, sourceIndex: 0 }],
      },
      {
        id: "draft-new",
        tableIndex: null,
        handKeys: [...entries.map((entry) => entry.key), "reclaimed-joker-0-1"],
        entries: [
          ...entries,
          {
            key: "reclaimed-joker-0-1",
            card: { isJoker: true },
            sourceIndex: -1,
            isVirtual: true,
          },
        ],
      },
    ]);

    expect(validation).toEqual({ canSubmit: false, reason: "missing-own-composition" });
  });

  it("allows an unopened player to reclaim and reuse a joker after staging an own composition", () => {
    const openingEntries = buildHandEntries([
      { rank: 10, suit: 2 },
      { rank: 11, suit: 2 },
      { rank: 12, suit: 2 },
      { isJoker: true },
    ]);
    const reclaimedJokerEntries = buildHandEntries([
      { rank: 8, suit: 1 },
      { rank: 9, suit: 1 },
    ]);

    const validation = validateOpeningTablePlay(false, [
      {
        id: "draft-opening",
        tableIndex: null,
        handKeys: openingEntries.map((entry) => entry.key),
        entries: openingEntries,
      },
      {
        id: "draft-reclaim",
        tableIndex: 0,
        handKeys: ["6-0-1"],
        reclaimTargets: { "6-0-1": 1 },
        entries: [{ key: "6-0-1", card: { rank: 6, suit: 0 }, sourceIndex: 0 }],
      },
      {
        id: "draft-reused-joker",
        tableIndex: null,
        handKeys: [...reclaimedJokerEntries.map((entry) => entry.key), "reclaimed-joker-0-1"],
        entries: [
          ...reclaimedJokerEntries,
          {
            key: "reclaimed-joker-0-1",
            card: { isJoker: true },
            sourceIndex: -1,
            isVirtual: true,
          },
        ],
      },
    ]);

    expect(validation).toEqual({ canSubmit: true });
  });
});
