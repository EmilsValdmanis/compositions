import { useEffect, useEffectEvent, useRef, useState } from "react";
import { buildDraftCompositionSnapshot } from "#/game/board/drafts/submission";
import { resolveDraftViews } from "#/game/board/drafts/views";
import { useOptionalGameConnected } from "#/realtime/game-websocket-provider";
import type { GameBoardOptions } from "./board-state";

const DRAFT_SYNC_DEBOUNCE_MS = 120;

export function useDraftSync(
  scope: string | null,
  hasDrawn: boolean,
  previewing: boolean,
  views: ReturnType<typeof resolveDraftViews>["draftedCompositionsView"],
  onUpdate: GameBoardOptions["onUpdateTurnDrafts"],
) {
  // The server can echo an otherwise identical snapshot. Compare just the wire
  // payload so echoes and hand reordering never trigger another draft update.
  const connected = useOptionalGameConnected();
  const hasUpdate = Boolean(onUpdate);
  const snapshots =
    scope && hasUpdate && connected && !previewing
      ? views.map(buildDraftCompositionSnapshot)
      : null;
  const signature = snapshots ? JSON.stringify(snapshots) : null;
  const lastSent = useRef<{
    scope: string | null;
    signature: string | null;
    startedFresh: boolean;
  }>({
    scope: null,
    signature: null,
    startedFresh: false,
  });
  const suppressed = useRef<{ scope: string | null; active: boolean }>({
    scope: null,
    active: false,
  });
  const [syncVersion, setSyncVersion] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  function cancelPending() {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
  }

  const sync = useEffectEvent(() => {
    return snapshots ? onUpdate?.({ compositions: snapshots }) : "unavailable";
  });

  useEffect(() => {
    if (lastSent.current.scope !== scope) {
      cancelPending();
      // A turn observed before drawing starts with no server draft. A board
      // mounted mid-turn (already drawn) may need a single clear if a prior
      // draft survived navigation or reconnect.
      lastSent.current = { scope, signature: null, startedFresh: !hasDrawn };
      suppressed.current = { scope, active: false };
    }
    if (!connected) {
      cancelPending();
      // After a disconnect, the server may have missed the latest local draft
      // or still hold a previous one. Force resynchronization once reconnected.
      if (scope) lastSent.current = { scope, signature: null, startedFresh: false };
      return;
    }
    if (!scope || !hasUpdate || previewing || signature === null) {
      cancelPending();
      return;
    }
    if (suppressed.current.scope === scope && suppressed.current.active) {
      cancelPending();
      return;
    }
    if (signature === lastSent.current.signature) {
      cancelPending();
      return;
    }
    if (
      signature === "[]" &&
      lastSent.current.signature === null &&
      lastSent.current.startedFresh
    ) {
      cancelPending();
      return;
    }
    cancelPending();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (suppressed.current.scope === scope && suppressed.current.active) return;
      if (sync()) return;
      lastSent.current = { ...lastSent.current, scope, signature };
    }, DRAFT_SYNC_DEBOUNCE_MS);
    return cancelPending;
  }, [scope, hasDrawn, connected, previewing, signature, hasUpdate, syncVersion]);

  useEffect(() => cancelPending, []);

  return {
    beginSubmit() {
      cancelPending();
      suppressed.current = { scope, active: true };
    },
    cancelSubmit() {
      if (suppressed.current.scope === scope && suppressed.current.active) {
        suppressed.current.active = false;
        setSyncVersion((version) => version + 1);
      }
    },
  };
}
