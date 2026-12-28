// @vitest-environment jsdom
import { describe, expect, it, vi } from "bun:test";
import { boardTarget, keyboardTarget, measureKeyboardTargets } from "./hit-testing";
import { draftTarget, placeDraftCard } from "./drop";
import {
  DISCARD_DROP_ID,
  draftCompositionDropId,
  HAND_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionEdgeDropId,
  tableCompositionJokerDropId,
} from "./drop-targets";

function zone(parent: HTMLElement, id: string, left = 0, width = 10) {
  const element = document.createElement("div");
  element.dataset.dropId = id;
  element.getBoundingClientRect = () => new DOMRect(left, 0, width, 10);
  parent.append(element);
  return element;
}

function collision(ids: string[], pointer: number, handKeys: string[] = []) {
  const board = document.createElement("div");
  const table = ids.includes(NEW_COMPOSITION_DROP_ID)
    ? zone(board, NEW_COMPOSITION_DROP_ID)
    : board;
  const hand = ids.includes(HAND_DROP_ID) ? zone(board, HAND_DROP_ID) : board;
  for (const id of ids) {
    if (id === HAND_DROP_ID || id === NEW_COMPOSITION_DROP_ID) continue;
    if (id === DISCARD_DROP_ID) zone(board, id);
    else if (handKeys.includes(id)) zone(hand, id, 8);
    else zone(table, id);
  }
  return boardTarget(board, pointer, 5);
}

describe("board input", () => {
  it("prioritizes reclaim and edge targets above overlapping cards and the table", () => {
    const edge = tableCompositionEdgeDropId(0, "end");
    const joker = tableCompositionJokerDropId(0, 1);
    const targets = [NEW_COMPOSITION_DROP_ID, "card", edge];
    expect(collision([...targets, joker], 5)).toBe(joker);
    expect(collision(targets, 5)).toBe(edge);
    expect(collision([NEW_COMPOSITION_DROP_ID, "card"], 5)).toBe("card");
  });

  it("snaps gaps in the hand to a card and leaves outside drops unclaimed", () => {
    const targets = [HAND_DROP_ID, "card"];
    const hiddenEdge = tableCompositionEdgeDropId(0, "end");
    expect(collision([...targets, hiddenEdge], 5, ["card"])).toBe("card");
    expect(collision([DISCARD_DROP_ID, hiddenEdge], 5)).toBe(DISCARD_DROP_ID);
    expect(collision([hiddenEdge], 5)).toBeNull();
    expect(collision(["card", NEW_COMPOSITION_DROP_ID], 9, ["card"])).toBe(NEW_COMPOSITION_DROP_ID);
    expect(collision(targets, -10, ["card"])).toBeNull();
  });

  it("uses the visible draft slot through overlap, the caption and the left padding", () => {
    const board = document.createElement("div");
    const table = zone(board, NEW_COMPOSITION_DROP_ID, 0, 240);
    const draftId = draftCompositionDropId("a");
    const draft = zone(table, draftId, 10, 210);
    for (const [i, id] of ["first", "second", "third"].entries()) {
      const slot = zone(draft, id);
      slot.dataset.draftSlot = "";
      slot.getBoundingClientRect = () => new DOMRect(20 + i * 50, 3, 80, 6);
    }

    expect(boardTarget(board, 12, 4)).toBe("first");
    expect(boardTarget(board, 69, 4)).toBe("first");
    expect(boardTarget(board, 71, 4)).toBe("second");
    expect(boardTarget(board, 71, 1)).toBe("second");
    expect(boardTarget(board, 121, 4)).toBe("third");
    expect(boardTarget(board, 210, 4)).toBe(draftId);
    expect(boardTarget(board, 221, 4)).toBe(NEW_COMPOSITION_DROP_ID);
  });

  it("moves by one card across the center of the draft and the table", () => {
    const board = document.createElement("div");
    const table = zone(board, NEW_COMPOSITION_DROP_ID, -100, 480);
    const draft = zone(table, draftCompositionDropId("a"), -10, 300);
    for (let i = 0; i < 4; i++) zone(draft, String(i), i * 60, 100).dataset.draftSlot = "";
    const targets = measureKeyboardTargets(board);
    const [left, right] = targets.slice(3, 5);
    expect(keyboardTarget(targets, left!, "ArrowRight")).toBe(right!);
    expect(keyboardTarget(targets, right!, "ArrowLeft")).toBe(left!);
  });

  it("measures only the zone under the pointer and keeps ties in document order", () => {
    const board = document.createElement("div");
    const table = zone(board, NEW_COMPOSITION_DROP_ID, 0, 40);
    const hidden = zone(table, tableCompositionEdgeDropId(0, "start"));
    const measureEdge = vi.spyOn(hidden, "getBoundingClientRect");
    const hand = zone(board, HAND_DROP_ID, 0, 20);
    const first = zone(hand, "first", 0, 14);
    const measureCard = vi.spyOn(first, "getBoundingClientRect");
    zone(hand, "second", 6, 14);
    expect(boardTarget(board, 10, 5)).toBe("first");
    expect(boardTarget(board, 11, 5)).toBe("second");
    expect(measureEdge).not.toHaveBeenCalled();
    expect(measureCard).toHaveBeenCalledTimes(2);
    expect(boardTarget(board, 35, 5)).toBe(NEW_COMPOSITION_DROP_ID);
    expect(measureCard).toHaveBeenCalledTimes(2);
    expect(measureEdge).toHaveBeenCalledOnce();
  });

  it("uses hand order across wrapped rows even when a clipped edge is closer", () => {
    const first = { id: "a", rect: { left: 100, right: 140, top: 50, bottom: 110 }, inHand: true };
    const next = { id: "b", rect: { left: 10, right: 50, top: 110, bottom: 170 }, inHand: true };
    const edge = {
      id: "edge",
      rect: { left: 110, right: 150, top: 50, bottom: 110 },
      inHand: false,
    };
    expect(keyboardTarget([first, edge, next], first, "ArrowRight")).toBe(next);
  });

  it("can retarget the only card on a row from a reclaim to an edge", () => {
    const table = [
      {
        type: "run" as const,
        cards: [{ rank: 5, suit: 0 }, { isJoker: true as const }, { rank: 7, suit: 0 }],
        points: 18,
        complete: false,
      },
    ];
    const reclaim = draftTarget(tableCompositionJokerDropId(0, 1), new Map())!;
    const start = draftTarget(tableCompositionEdgeDropId(0, "start"), new Map())!;
    const drafts = placeDraftCard([], "six", reclaim, table, "draft-1");
    expect(drafts[0]?.reclaimTargets).toEqual({ six: 1 });
    const moved = placeDraftCard(drafts, "six", start, table, "draft-2");
    expect(moved).toHaveLength(1);
    expect(moved[0]?.cardInsertIndices).toEqual({ six: 3 });
    expect(moved[0]?.reclaimTargets?.six).toBeUndefined();
    expect(drafts[0]?.reclaimTargets).toEqual({ six: 1 });
  });
});
