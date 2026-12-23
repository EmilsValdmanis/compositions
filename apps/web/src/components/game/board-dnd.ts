import type { CardSnapshot } from "@compositions/protocol";
import {
  type CollisionDetection,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  type Modifier,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { hasSortableData, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  DISCARD_DROP_ID,
  HAND_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionDropId,
  tableCompositionEdgeDropId,
  tableCompositionEdgeTargetFromDropId,
  tableCompositionJokerTargetFromDropId,
} from "#/components/game/board-drop-targets";

const CARD_OVERLAY_VIEWPORT_MARGIN = 8;

const keepCardOverlayInViewport: Modifier = ({ overlayNodeRect, transform, windowRect }) => {
  if (!overlayNodeRect || !windowRect) {
    return transform;
  }

  const minX = windowRect.left + CARD_OVERLAY_VIEWPORT_MARGIN - overlayNodeRect.left;
  const maxX = windowRect.right - CARD_OVERLAY_VIEWPORT_MARGIN - overlayNodeRect.right;
  const minY = windowRect.top + CARD_OVERLAY_VIEWPORT_MARGIN - overlayNodeRect.top;
  const maxY = windowRect.bottom - CARD_OVERLAY_VIEWPORT_MARGIN - overlayNodeRect.bottom;

  return {
    ...transform,
    x: Math.min(Math.max(transform.x, minX), maxX),
    y: Math.min(Math.max(transform.y, minY), maxY),
  };
};

export const overlayModifiers = [keepCardOverlayInViewport];

// Rows scrolled out of the table can overlap the hand's screen coordinates.
// Horizontal keys follow hand order, even when a hidden table edge is closer.
const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const { over, droppableRects } = args.context;
  const row = hasSortableData(over) ? over.data.current.sortable : undefined;
  const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  if (!step || row?.containerId !== HAND_DROP_ID) return sortableKeyboardCoordinates(event, args);
  event.preventDefault();
  const id = row.items[row.index + step];
  const next = id !== undefined && droppableRects.get(id);
  if (next) return { x: next.left, y: next.top };
};

export function useBoardSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates }),
  );
}

export function boardCollisions(handKeys: Set<string>): CollisionDetection {
  return (args) => {
    // Keyboard drags have a collision rectangle but no pointer coordinates.
    if (!args.pointerCoordinates) return closestCenter(args);
    const hits = pointerWithin(args);
    if (!hits.length) return hits;

    // A clipped table row may still have a hit box behind the piles or hand.
    const discard = hits.find(({ id }) => id === DISCARD_DROP_ID);
    if (discard) return [discard];
    const hand = hits.find(({ id }) => id === HAND_DROP_ID);
    if (hand) {
      const card = hits.find(({ id }) => handKeys.has(String(id)));
      if (card) return [card];
      if (!handKeys.size) return [hand];

      // In a gap, snap to the nearest hand card.
      const droppableContainers = args.droppableContainers.filter(({ id }) =>
        handKeys.has(String(id)),
      );
      const closest = closestCenter({ ...args, droppableContainers });
      return closest.length ? closest : [hand];
    }
    const table = hits.find(({ id }) => id === NEW_COMPOSITION_DROP_ID);
    if (!table) return [];

    // Preserve dnd-kit's distance order within each kind of table target.
    const target =
      hits.find(({ id }) => tableCompositionJokerTargetFromDropId(String(id))) ??
      hits.find(({ id }) => tableCompositionEdgeTargetFromDropId(String(id))) ??
      hits.find(({ id }) => id !== NEW_COMPOSITION_DROP_ID && !handKeys.has(String(id)));
    return [target ?? table];
  };
}

// Keep global drag state out of the card list. Expose only changes that affect this row.
export function useCompositionDrop(index: number, enabled: boolean) {
  const { active, over, setNodeRef, isOver } = useDroppable({
    id: tableCompositionDropId(index),
    disabled: !enabled,
    resizeObserverConfig: { disabled: !enabled },
  });
  const overId = over?.id;
  const startActive = overId === tableCompositionEdgeDropId(index, "start");
  const endActive = overId === tableCompositionEdgeDropId(index, "end");
  const joker = typeof overId === "string" ? tableCompositionJokerTargetFromDropId(overId) : null;
  const activeJokerIndex = joker?.compositionIndex === index ? joker.jokerIndex : undefined;
  const draggedCard = enabled
    ? (active?.data.current?.card as CardSnapshot | undefined)
    : undefined;
  const hovering = Boolean(
    draggedCard && (isOver || startActive || endActive || activeJokerIndex !== undefined),
  );
  return { setNodeRef, isOver, hovering, startActive, endActive, activeJokerIndex, draggedCard };
}
