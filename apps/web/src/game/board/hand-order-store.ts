import { useHydrated } from "@tanstack/react-router";
import { useSelector } from "@tanstack/react-store";
import { createStore } from "@tanstack/store";
import { handOrder } from "@compositions/protocol";
import { z } from "zod";

const handOrderSchema = z.object({ orders: z.record(z.string(), handOrder.catch([])) });
type HandOrderState = z.infer<typeof handOrderSchema>;

const STORAGE_KEY = "compositions.game-hand-order:v1";
const MAX_ORDERS = 20;
const EMPTY_ORDER: string[] = [];

function recentOrders(orders: HandOrderState["orders"]) {
  return Object.fromEntries(Object.entries(orders).slice(-MAX_ORDERS));
}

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

    const { orders } = handOrderSchema.parse(JSON.parse(stored));
    const state = { orders: recentOrders(orders) };
    if (Object.keys(orders).length > MAX_ORDERS) persistState(state);
    return state;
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
    if (sameStringArray(currentOrder, order) && Object.keys(current.orders).at(-1) === scopeKey) {
      return current;
    }

    const orders = { ...current.orders };
    delete orders[scopeKey];
    orders[scopeKey] = order;
    nextState = { orders: recentOrders(orders) };

    return nextState;
  });

  if (nextState) {
    persistState(nextState);
  }
}
