import { useIsNewCompositionDropActive } from "#/game/board/drag/drag-store";
import { NEW_COMPOSITION_DROP_ID } from "#/game/board/drag/drop-targets";
import { minimumOpeningPoints } from "@compositions/game";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { CompositionActivitySnapshot, PlayerSnapshot } from "@compositions/protocol";
import { CompositionRow } from "./composition-row";
import type { boardTableState, VisibleTableComposition } from "./table-state";
import { BoardSelection } from "./selection-context";
import { observeTableLayout } from "./table-layout";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { DraftCompositionsSection } from "#/game/board/drafts/draft-compositions";

function TableComposition({
  composition,
  players,
  activity,
  canCompose,
  viewerPlayerId,
  invalidEntryKeys,
}: {
  composition: VisibleTableComposition;
  players: PlayerSnapshot[];
  activity?: CompositionActivitySnapshot;
  canCompose: boolean;
  viewerPlayerId?: string;
  invalidEntryKeys: Set<string>;
}) {
  const changePlayerId = composition.draftPlayerId ?? activity?.playerId;
  const animateRemoteChanges = Boolean(
    !composition.interactive && changePlayerId && changePlayerId !== viewerPlayerId,
  );

  return (
    <div className="table-set relative flex-none px-4 py-composition focus-within:z-3 @max-[45rem]/board:px-set-gutter compact-draft:py-0.5">
      <CompositionRow
        composition={composition.snapshot}
        index={composition.tableIndex}
        draft={composition.draft}
        players={players}
        stagedEntryPlayerId={composition.draftPlayerId}
        stagedEntriesInteractive={composition.interactive}
        animateStagedEntries={animateRemoteChanges}
        dropTargetsEnabled={canCompose}
        activity={activity}
        invalidEntryKeys={invalidEntryKeys}
      />
    </div>
  );
}

function TableCompositionsSection({
  tableCompositions,
  activityByIndex,
  players,
  canCompose,
  viewerPlayerId,
  invalidEntryKeys,
}: {
  tableCompositions: VisibleTableComposition[];
  activityByIndex: Map<number, CompositionActivitySnapshot>;
  players: PlayerSnapshot[];
  canCompose: boolean;
  viewerPlayerId?: string;
  invalidEntryKeys: Set<string>;
}) {
  if (tableCompositions.length === 0) return null;

  return (
    <div className="table-main w-full shrink-0 overflow-visible">
      <div
        data-slot="table-compositions"
        className="table-sets flex w-full flex-wrap items-center justify-center-safe"
      >
        {tableCompositions.map((composition) => (
          <TableComposition
            key={composition.key}
            composition={composition}
            players={players}
            activity={activityByIndex.get(composition.tableIndex)}
            canCompose={canCompose}
            viewerPlayerId={viewerPlayerId}
            invalidEntryKeys={invalidEntryKeys}
          />
        ))}
      </div>
    </div>
  );
}

const guide = "table-guide rounded-panel border-2 border-dashed border-guide-border bg-guide";
const boundary = "pointer-events-none absolute inset-x-0 h-px";

function TablePageButton({
  direction,
  onPage,
}: {
  direction: -1 | 1;
  onPage: (direction: number) => void;
}) {
  const up = direction < 0;
  return (
    <button
      type="button"
      className={cn(
        "absolute right-1 z-4 grid size-9 place-items-center rounded-circle border border-primary-foreground bg-primary text-primary-foreground shadow-tide",
        up ? "top-1" : "bottom-1",
      )}
      onClick={() => onPage(direction)}
      aria-label={up ? m.board_scroll_up() : m.board_scroll_down()}
    >
      <HugeiconsIcon icon={up ? ArrowUp01Icon : ArrowDown01Icon} className="w-5" />
    </button>
  );
}

// Let the browser track the two edges. Nothing needs to re-render on scroll
// until an edge enters or leaves the available table area.
function TableScrollArea({ children }: { children: ReactNode }) {
  const selection = use(BoardSelection);
  const scroller = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLSpanElement>(null);
  const end = useRef<HTMLSpanElement>(null);
  const [above, setAbove] = useState(false);
  const [below, setBelow] = useState(false);
  const reduced = useShouldReduceMotion();
  useEffect(() => {
    if (
      !scroller.current ||
      !start.current ||
      !end.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === start.current) setAbove(!entry.isIntersecting);
          if (entry.target === end.current) setBelow(!entry.isIntersecting);
        }
      },
      { root: scroller.current, rootMargin: "4px 0px" },
    );
    observer.observe(start.current);
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);

  function page(direction: number) {
    const node = scroller.current;
    if (node)
      node.scrollBy({
        top: direction * node.clientHeight * 0.8,
        behavior: reduced ? "instant" : "smooth",
      });
  }

  return (
    <>
      <div
        ref={scroller}
        data-board-scroll=""
        className="table-scroll relative grid h-full min-w-0 grid-cols-1 grid-rows-[minmax(100%,max-content)] overflow-auto overscroll-none"
      >
        {selection?.canStartGroup ? (
          <button
            type="button"
            className={cn(
              guide,
              "pointer-events-auto static m-0.5 cursor-pointer [grid-area:1/1] focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-action",
            )}
            aria-label={m.board_new_composition()}
            onClick={() => selection.place({ type: "new" })}
          />
        ) : null}
        <div className="table-groups relative m-auto flex w-full flex-col gap-(--surface-gap) py-composition [grid-area:1/1]">
          <span ref={start} className={cn(boundary, "top-0")} aria-hidden="true" />
          {children}
          <span ref={end} className={cn(boundary, "bottom-0")} aria-hidden="true" />
        </div>
      </div>
      {above && <TablePageButton direction={-1} onPage={page} />}
      {below && <TablePageButton direction={1} onPage={page} />}
    </>
  );
}

export function GameBoardTable({
  table,
  readyToDiscard,
  players,
  canCompose,
  viewerPlayerId,
  openingTurn = false,
  invalidCompositionIds,
  invalidEntryKeys = new Set<string>(),
}: {
  table: ReturnType<typeof boardTableState>;
  readyToDiscard?: boolean;
  players: PlayerSnapshot[];
  canCompose: boolean;
  viewerPlayerId?: string;
  openingTurn?: boolean;
  invalidCompositionIds?: Set<string>;
  invalidEntryKeys?: Set<string>;
}) {
  const shouldReduceMotion = useShouldReduceMotion();
  const { newCompositions, activity: turnActivity } = table;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const draftSectionRef = useRef<HTMLDivElement>(null);
  const previousNewCompositionCountRef = useRef(newCompositions.length);
  const isOverNewCompositionBoard = useIsNewCompositionDropActive();

  useLayoutEffect(() => {
    if (surfaceRef.current) return observeTableLayout(surfaceRef.current);
  }, [table]);

  useEffect(() => {
    const previousCount = previousNewCompositionCountRef.current;
    previousNewCompositionCountRef.current = newCompositions.length;

    if (newCompositions.length <= previousCount) {
      return;
    }

    draftSectionRef.current?.lastElementChild?.scrollIntoView?.({
      behavior: shouldReduceMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [newCompositions.length, shouldReduceMotion]);

  return (
    <div
      ref={surfaceRef}
      data-drop-id={canCompose ? NEW_COMPOSITION_DROP_ID : undefined}
      data-over={isOverNewCompositionBoard || undefined}
      className="relative h-full min-w-0"
      data-opening-state={
        openingTurn && table.total != null
          ? readyToDiscard
            ? "ready"
            : invalidCompositionIds && table.total < minimumOpeningPoints
              ? "short"
              : undefined
          : undefined
      }
    >
      {canCompose && isOverNewCompositionBoard ? (
        <div aria-hidden="true" className={cn(guide, "pointer-events-none absolute inset-0.5")} />
      ) : null}
      <TableScrollArea>
        <TableCompositionsSection
          tableCompositions={table.compositions}
          activityByIndex={table.activityByIndex}
          players={players}
          canCompose={canCompose}
          viewerPlayerId={viewerPlayerId}
          invalidEntryKeys={invalidEntryKeys}
        />

        <DraftCompositionsSection
          sectionRef={draftSectionRef}
          opening={openingTurn}
          total={table.total}
          stagedNewDrafts={table.stagedNewDrafts}
          newCompositions={table.newCompositions}
          players={players}
          turnPlayerId={turnActivity?.playerId}
          animateStagedDrafts={Boolean(
            turnActivity?.playerId && turnActivity.playerId !== viewerPlayerId,
          )}
          invalidCompositionIds={invalidCompositionIds ?? new Set<string>()}
        />
      </TableScrollArea>
    </div>
  );
}
