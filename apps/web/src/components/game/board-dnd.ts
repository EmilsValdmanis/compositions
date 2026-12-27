import { createContext, use } from "react";
import { useSelector } from "@tanstack/react-store";
import { createStore, shallow, type Store } from "@tanstack/store";
import type { CardSnapshot } from "@compositions/protocol";
import {
  DISCARD_DROP_ID,
  HAND_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  tableCompositionDropId,
  tableCompositionEdgeDropId,
  tableCompositionJokerTargetFromDropId,
  tableDropPriority,
} from "./board-drop-targets";

export type DragSource = { id: string; drawSource?: "deck" | "discard" };
export type DragState = { id: string; card?: CardSnapshot; over: string | null };
export type DragStore = Store<DragState | null>;

const emptyDragStore = createStore<DragState | null>(null);

export function createDragStore(): DragStore {
  return createStore<DragState | null>(null);
}

export const BoardDragHelp = createContext<string | undefined>(undefined);
export const BoardDrag = createContext<DragStore | null>(null);

function useDragStore() {
  return use(BoardDrag) ?? emptyDragStore;
}

export function useIsDragged(dragId: string) {
  const store = useDragStore();
  return useSelector(store, (drag) => drag?.id === dragId);
}

export function useIsDropOver(id: string | undefined) {
  const store = useDragStore();
  return useSelector(store, (drag) => Boolean(id && drag?.over === id));
}

export function useIsNewCompositionDropActive() {
  const store = useDragStore();
  return useSelector(store, (drag) => Boolean(drag?.card && drag.over === NEW_COMPOSITION_DROP_ID));
}

export function useCompositionDrop(index: number, enabled: boolean) {
  const store = useDragStore();
  const dropId = enabled ? tableCompositionDropId(index) : undefined;
  const startId = tableCompositionEdgeDropId(index, "start");
  const endId = tableCompositionEdgeDropId(index, "end");
  const state = useSelector(
    store,
    (drag) => {
      if (!enabled || !drag) {
        return {
          isOver: false,
          hovering: false,
          startActive: false,
          endActive: false,
          activeJokerIndex: undefined as number | undefined,
          draggedCard: undefined as CardSnapshot | undefined,
        };
      }
      const overId = drag.over;
      const isOver = overId === dropId;
      const startActive = overId === startId;
      const endActive = overId === endId;
      const joker = overId ? tableCompositionJokerTargetFromDropId(overId) : null;
      const activeJokerIndex = joker?.compositionIndex === index ? joker.jokerIndex : undefined;
      const draggedCard = drag.card;
      const hovering = Boolean(
        draggedCard && (isOver || startActive || endActive || activeJokerIndex !== undefined),
      );
      return {
        isOver,
        hovering,
        startActive,
        endActive,
        activeJokerIndex,
        draggedCard,
      };
    },
    { compare: shallow },
  );
  return { dropId, ...state };
}

type Bounds = Pick<DOMRect, "left" | "top" | "right" | "bottom">;
type Target = { id: string; rect: Bounds; inHand: boolean };
const cx = (r: Bounds) => (r.left + r.right) / 2;
const cy = (r: Bounds) => (r.top + r.bottom) / 2;
function inside(r: Bounds, x: number, y: number) {
  return r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
}

// A keyboard move can cross zones, so it needs every visible drop target.
export function measureKeyboardTargets(board: HTMLElement) {
  return Array.from(board.querySelectorAll<HTMLElement>("[data-drop-id]"), (el) => ({
    id: el.dataset.dropId!,
    rect: el.getBoundingClientRect(),
    inHand: !!el.closest(".hand-cell"),
    el,
  }));
}

// A scrolled row can have cards behind the hand or piles. Test the drop
// zones in front-to-back order and only measure children in the active one.
const zones = [DISCARD_DROP_ID, HAND_DROP_ID, NEW_COMPOSITION_DROP_ID] as const;

export function boardTarget(board: HTMLElement, x: number, y: number) {
  for (const zone of zones) {
    const area = board.querySelector<HTMLElement>(`[data-drop-id="${zone}"]`);
    if (!area || !inside(area.getBoundingClientRect(), x, y)) continue;
    if (zone === DISCARD_DROP_ID) return zone;
    return closestTarget(area, zone, x, y);
  }
  return null;
}

function closestTarget(area: HTMLElement, zone: string, x: number, y: number) {
  // Only the hand snaps across gaps. Among overlapping targets, prefer
  // the most specific action, then the closest center, then DOM order.
  const hand = zone === HAND_DROP_ID;
  let best = zone;
  let priority = -1;
  let distance = Infinity;
  for (const el of area.querySelectorAll<HTMLElement>("[data-drop-id]")) {
    const rect = el.getBoundingClientRect();
    const hit = inside(rect, x, y);
    if (!hand && !hit) continue;
    const id = el.dataset.dropId!;
    const rank = hand ? Number(hit) : tableDropPriority(id);
    if (rank < priority) continue;
    const d = (cx(rect) - x) ** 2 + (cy(rect) - y) ** 2;
    if (rank === priority && d >= distance) continue;
    best = id;
    priority = rank;
    distance = d;
  }
  return best;
}

// Horizontal keys follow hand order. Other moves use the nearest target in that direction.
export function keyboardTarget<T extends Target>(targets: T[], current: T, key: string) {
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
  if (current.inHand && horizontal) {
    const hand = targets.filter((t) => t.inHand);
    return hand[hand.indexOf(current) + sign];
  }
  const along = horizontal ? cx : cy;
  const across = horizontal ? cy : cx;
  let best: T | undefined;
  let cost = Infinity;
  for (const target of targets) {
    if (
      target.id === HAND_DROP_ID ||
      target.id === current.id ||
      /^table-composition-\d+$/.test(target.id)
    )
      continue;
    const distance = (along(target.rect) - along(current.rect)) * sign;
    if (distance < 1) continue;
    const score = distance ** 2 + 2 * (across(target.rect) - across(current.rect)) ** 2;
    if (score < cost) {
      best = target;
      cost = score;
    }
  }
  return best;
}

export function overlayPosition(x: number, y: number, width: number, height: number) {
  const left = Math.max(8, Math.min(x, window.innerWidth - width - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - height - 8));
  return `translate3d(${left}px, ${top}px, 0)`;
}
