import { createContext, use } from "react";
import { useSelector } from "@tanstack/react-store";
import { createStore, shallow, type Store } from "@tanstack/store";
import type { CardSnapshot } from "@compositions/protocol";
import type { HandEntry } from "#/game/cards/card";
import {
  NEW_COMPOSITION_DROP_ID,
  tableCompositionDropId,
  tableCompositionEdgeDropId,
  tableCompositionJokerTargetFromDropId,
} from "./drop-targets";

export type DragSource = { id: string; drawSource?: "deck" | "discard" };
type DragState = { id: string; card?: CardSnapshot; over: string | null };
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

// Only the active draft needs to shift cards. Keep its drop rectangles in
// their original positions so a moving neighbour can't take over the drag.
export function useDraftSort(id: string, entries: HandEntry[]) {
  const store = useDragStore();
  return useSelector(
    store,
    (drag) => {
      if (!drag?.over) return null;
      const from = entries.findIndex((entry) => entry.key === drag.id);
      if (from < 0) return null;
      const to =
        drag.over === id
          ? entries.length - 1
          : entries.findIndex((entry) => entry.key === drag.over);
      return to < 0 ? null : { from, to };
    },
    { compare: shallow },
  );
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
