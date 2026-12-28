import { useState } from "react";

export function usePendingActions() {
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

  function markPending(id: string) {
    setPendingIds((current) => new Set(current).add(id));
  }

  function clearPending(id: string) {
    setPendingIds((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }

  return { pendingIds, markPending, clearPending };
}
