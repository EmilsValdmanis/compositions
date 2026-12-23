import type { CollisionDetection } from "@dnd-kit/core";
import { describe, expect, it } from "bun:test";
import { boardCollisions } from "./board-dnd";
import { draftTarget, placeDraftCard } from "./board-drop";
import {
  DISCARD_DROP_ID,
  HAND_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionEdgeDropId,
  tableCompositionJokerDropId,
} from "./board-drop-targets";

function collision(ids: string[], pointer: number | null, handKeys: string[] = []) {
  const box = (left: number) => ({
    left,
    top: 0,
    right: left + 10,
    bottom: 10,
    width: 10,
    height: 10,
  });
  const result = boardCollisions(new Set(handKeys))({
    collisionRect: box(3),
    pointerCoordinates: pointer === null ? null : { x: pointer, y: 5 },
    droppableContainers: ids.map((id) => ({ id })),
    droppableRects: new Map(ids.map((id) => [id, box(handKeys.includes(id) ? 8 : 0)])),
  } as Parameters<CollisionDetection>[0]);
  return result[0]?.id;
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
    expect(collision([hiddenEdge], 5)).toBeUndefined();
    expect(collision(["card", NEW_COMPOSITION_DROP_ID], 9, ["card"])).toBe(NEW_COMPOSITION_DROP_ID);
    expect(collision(targets, -10, ["card"])).toBeUndefined();
    expect(collision(["card"], null, ["card"])).toBe("card");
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
    expect(moved[0]?.cardInsertIndices).toEqual({ six: 0 });
    expect(moved[0]?.reclaimTargets?.six).toBeUndefined();
    expect(drafts[0]?.reclaimTargets).toEqual({ six: 1 });
  });
});
