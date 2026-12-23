import { useHydrated } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import { createStore } from "@tanstack/store";
import { z } from "zod";

const handOrderSchema = z.object({ orders: z.record(z.string(), z.array(z.string()).catch([])) });
type HandOrderState = z.infer<typeof handOrderSchema>;

const STORAGE_KEY = "compositions.game-hand-order:v1";
const EMPTY_ORDER: string[] = [];

function sameStringArray(a: string[], b: string[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function readInitialState(): HandOrderState {
  if (typeof window === "undefined") {
    return { orders: {} };
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return { orders: {} };
    }

    return handOrderSchema.parse(JSON.parse(stored));
  } catch {
    return { orders: {} };
  }
}

function persistState(state: HandOrderState) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep the in-memory order when storage is disabled or full.
  }
}

const handOrderStore = createStore(readInitialState());

export function usePersistedHandOrder(scopeKey: string | null) {
  // The server renders the dealt order without access to browser storage.
  const hydrated = useHydrated();
  return useSelector(handOrderStore, (state) =>
    hydrated && scopeKey ? (state.orders[scopeKey] ?? EMPTY_ORDER) : EMPTY_ORDER,
  );
}

export function setPersistedHandOrder(scopeKey: string | null, order: string[]) {
  if (!scopeKey) {
    return;
  }

  let nextState: HandOrderState | null = null;

  handOrderStore.setState((current) => {
    const currentOrder = current.orders[scopeKey] ?? EMPTY_ORDER;
    if (sameStringArray(currentOrder, order)) {
      return current;
    }

    nextState = {
      ...current,
      orders: {
        ...current.orders,
        [scopeKey]: order,
      },
    };

    return nextState;
  });

  if (nextState) {
    persistState(nextState);
  }
}
