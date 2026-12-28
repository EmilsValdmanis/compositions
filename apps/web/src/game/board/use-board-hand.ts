import { useEffect, useMemo, useRef, useState } from "react";
import type { HandEntry } from "#/game/cards/card";
import { applyHandEntryOrder } from "@compositions/game";
import { handEntryOrder, moveHandEntry } from "./hand-order";
import { setPersistedHandOrder, usePersistedHandOrder } from "./hand-order-store";
import { useOptionalGameConnected } from "#/realtime/game-websocket-provider";
import type { GameBoardOptions } from "./board-state";

export function useBoardHand(
  rawHand: HandEntry[],
  scope: string | null,
  previewing: boolean,
  round: number | undefined,
  onSetHandOrder: GameBoardOptions["onSetHandOrder"],
) {
  const persistedOrder = usePersistedHandOrder(scope);
  const [local, setLocal] = useState<{ scope: string | null; order: string[] } | null>(null);
  const order = local?.scope === scope ? local.order : persistedOrder;
  const hand = useMemo(() => applyHandEntryOrder(rawHand, order), [rawHand, order]);

  const connected = useOptionalGameConnected();
  const lastSent = useRef<string | null>(null);
  // Hover changes are transient. Only sync the settled preference. It is
  // applied to the cards still held at reveal, never to the live hand.
  useEffect(() => {
    if (!connected || !scope || !round || !onSetHandOrder) lastSent.current = null;
    if (previewing || !scope || !round) return;
    if (order.length) setPersistedHandOrder(scope, order);
    if (!connected || !onSetHandOrder) return;
    const signature = JSON.stringify([scope, round, order]);
    if (signature === lastSent.current) return;
    // An empty preference restores dealt order when changing devices.
    onSetHandOrder(round, order);
    lastSent.current = signature;
  }, [scope, order, previewing, round, connected, onSetHandOrder]);

  function orderHand(next: string[]) {
    setLocal({ scope, order: next });
  }

  function moveCard(key: string, overKey: string) {
    const next = moveHandEntry(hand, key, overKey);
    if (next !== hand) orderHand(handEntryOrder(next));
  }

  return { hand, orderHand, moveCard };
}
