import { BoardDrag } from "./board-dnd";
import {
  draftCompositionDropId,
  NEW_COMPOSITION_DROP_ID,
} from "#/components/game/board-drop-targets";
import { minimumOpeningPoints } from "@compositions/game";
import { keyedCards } from "#/components/game/card";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Cards01Icon from "@hugeicons/core-free-icons/Cards01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";
import { use, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { type DraftedCompositionView } from "#/components/game/game-board-view-state";
import {
  type CompositionActivitySnapshot,
  type DraftCompositionSnapshot,
  type PlayerSnapshot,
} from "@compositions/protocol";
import { CompositionRow } from "#/components/game/composition-row";
import { GameBoardDraftDropZone } from "#/components/game/game-board-draft-drop-zone";
import { GameCard } from "#/components/game/game-card";
import { SortableCard } from "#/components/game/game-card-input";
import {
  type boardTableState,
  type ScoredDraft,
  type VisibleTableComposition,
} from "#/components/game/game-board-table-state";
import {
  spectatorCardEnter,
  spectatorCardExit,
  spectatorCardExitTransition,
  spectatorCardTransition,
  spectatorCardVisible,
  spectatorCompositionEnter,
  spectatorCompositionExit,
} from "#/components/game/spectator-card-motion";
import { NewActivityLabel } from "#/components/game/game-view-utils";
import { Badge } from "#/components/ui/badge";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { BoardSelection } from "./use-board-selection";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "#/components/ui/empty";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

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
    <div className="table-set">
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
  openingTurn,
  players,
  canCompose,
  viewerPlayerId,
  invalidEntryKeys,
}: {
  tableCompositions: VisibleTableComposition[];
  openingTurn: boolean;
  activityByIndex: Map<number, CompositionActivitySnapshot>;
  players: PlayerSnapshot[];
  canCompose: boolean;
  viewerPlayerId?: string;
  invalidEntryKeys: Set<string>;
}) {
  if (tableCompositions.length === 0) {
    return (
      <div className="table-empty">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Cards01Icon} />
            </EmptyMedia>
            <EmptyTitle>{openingTurn ? m.opening_title() : m.no_compositions()}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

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

function DraftTotal({ points, opening }: { points: number | null; opening: boolean }) {
  return (
    <div className="flex min-h-5 shrink-0 items-center justify-center" role="status">
      <Badge variant="outline">
        {!opening && m.draft_total()}{" "}
        {points === null ? (
          <span title={m.complete_drafts_points()}>?</span>
        ) : (
          <AnimatedNumber value={points} />
        )}
        {opening && ` / ${minimumOpeningPoints}`} {m.points_unit()}
      </Badge>
    </div>
  );
}

function SpectatorNewDraft({
  composition,
  players,
  playerId,
  animateCards,
}: {
  composition: ScoredDraft<DraftCompositionSnapshot>;
  players: PlayerSnapshot[];
  playerId?: string;
  animateCards: boolean;
}) {
  const { pointTotal, complete } = composition;

  return (
    <div className="table-draft" data-completed-composition={complete || undefined}>
      <div className="draft-line">
        <NewActivityLabel players={players} playerId={playerId} />
        <Badge variant="outline">
          {pointTotal === null ? (
            <span title={m.complete_composition_points()}>?</span>
          ) : (
            <AnimatedNumber value={pointTotal} />
          )}{" "}
          {m.points_unit()}
        </Badge>
      </div>
      <div className="composition-card-track flex items-start gap-2" data-complete={complete}>
        <AnimatePresence initial={false} mode="popLayout">
          {keyedCards(composition.cards).map(({ card, key }, cardIndex) => (
            <motion.div
              key={key}
              layout="position"
              initial={animateCards ? spectatorCardEnter : false}
              animate={animateCards ? spectatorCardVisible : undefined}
              exit={
                animateCards
                  ? { ...spectatorCardExit, transition: spectatorCardExitTransition }
                  : undefined
              }
              transition={spectatorCardTransition}
              data-spectator-card-motion={animateCards ? "draft" : undefined}
              data-composition-card-wrap
              data-card-rank={card.rank}
              data-card-suit={card.suit}
              data-card-joker={card.isJoker || undefined}
              data-composition-card-overlap={complete && cardIndex > 0 ? "true" : undefined}
            >
              <GameCard card={card} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function EditableNewDraft({
  number,
  composition,
  players,
  invalid,
}: {
  number: number;
  composition: ScoredDraft<DraftedCompositionView>;
  players: PlayerSnapshot[];
  invalid: boolean;
}) {
  const { pointTotal, complete } = composition;
  const selection = use(BoardSelection);
  return (
    <div data-onboarding-target="new-composition" className="w-fit rounded-3xl">
      <GameBoardDraftDropZone
        id={draftCompositionDropId(composition.id)}
        completedComposition={complete}
        className={cn(
          "table-draft",
          invalid ? "border-destructive bg-destructive/5 ring-1 ring-destructive/30" : null,
        )}
        invalid={invalid}
      >
        <div className="draft-line">
          <NewActivityLabel players={players} />
          {selection?.selected.length ? (
            <button
              type="button"
              className="draft-add"
              aria-label={m.board_add_draft({ number })}
              onClick={() => selection.place({ type: "draft", id: composition.id })}
            >
              +
            </button>
          ) : null}
          <Badge variant="outline">
            {pointTotal === null ? (
              <span title={m.complete_composition_points()}>?</span>
            ) : (
              <AnimatedNumber value={pointTotal} />
            )}{" "}
            {m.points_unit()}
          </Badge>
        </div>

        <div className="composition-card-track flex items-start gap-2" data-complete={complete}>
          {composition.entries.map((entry, entryIndex) => (
            <div
              key={entry.key}
              data-composition-card-wrap
              data-card-rank={entry.card.rank}
              data-card-suit={entry.card.suit}
              data-card-joker={entry.card.isJoker || undefined}
              data-composition-card-overlap={complete && entryIndex > 0 ? "true" : undefined}
            >
              <SortableCard card={entry.card} id={entry.key} />
            </div>
          ))}
        </div>
      </GameBoardDraftDropZone>
    </div>
  );
}

function DraftCompositionsSection({
  sectionRef,
  opening,
  total,
  stagedNewDrafts,
  newCompositions,
  players,
  turnPlayerId,
  animateStagedDrafts,
  invalidCompositionIds,
  showNewCompositionDropCue,
}: {
  sectionRef: RefObject<HTMLDivElement | null>;
  opening: boolean;
  total: number | null | undefined;
  stagedNewDrafts: ScoredDraft<DraftCompositionSnapshot>[];
  newCompositions: ScoredDraft<DraftedCompositionView>[];
  players: PlayerSnapshot[];
  turnPlayerId?: string;
  animateStagedDrafts: boolean;
  invalidCompositionIds: Set<string>;
  showNewCompositionDropCue: boolean;
}) {
  const selection = use(BoardSelection);
  return (
    <div ref={sectionRef} className="draft-sets">
      {showNewCompositionDropCue && newCompositions.length === 0 ? (
        <button
          type="button"
          data-onboarding-target="new-composition"
          className="draft-cue"
          disabled={!selection?.selected.length}
          onClick={() => selection?.place({ type: "new" })}
        >
          <HugeiconsIcon icon={Cards01Icon} className="size-5" aria-hidden="true" />
          {m.onboarding_drop_cards_here()}
        </button>
      ) : null}
      {total !== undefined ? <DraftTotal points={total} opening={opening} /> : null}

      <AnimatePresence initial={false} mode="popLayout">
        {animateStagedDrafts
          ? stagedNewDrafts.map((composition) => (
              <motion.div
                key={composition.id}
                layout="position"
                initial={spectatorCompositionEnter}
                animate={spectatorCardVisible}
                exit={{
                  ...spectatorCompositionExit,
                  transition: spectatorCardExitTransition,
                }}
                transition={spectatorCardTransition}
                data-spectator-composition-motion="draft"
              >
                <SpectatorNewDraft
                  composition={composition}
                  players={players}
                  playerId={turnPlayerId}
                  animateCards
                />
              </motion.div>
            ))
          : null}
      </AnimatePresence>
      {!animateStagedDrafts
        ? stagedNewDrafts.map((composition) => (
            <SpectatorNewDraft
              key={composition.id}
              composition={composition}
              players={players}
              playerId={turnPlayerId}
              animateCards={false}
            />
          ))
        : null}

      {newCompositions.map((composition, index) => (
        <EditableNewDraft
          number={index + 1}
          key={composition.id}
          composition={composition}
          players={players}
          invalid={invalidCompositionIds.has(composition.id)}
        />
      ))}
    </div>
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
      <div ref={scroller} data-board-scroll="" className="table-scroll">
        {selection?.canStartGroup ? (
          <button
            type="button"
            className="table-guide"
            aria-label={m.board_new_composition()}
            onClick={() => selection.place({ type: "new" })}
          />
        ) : null}
        <div className="table-groups">
          <span ref={start} className="table-boundary top-0" aria-hidden="true" />
          {children}
          <span ref={end} className="table-boundary bottom-0" aria-hidden="true" />
        </div>
      </div>
      {above ? (
        <button
          className="table-page top-1"
          type="button"
          onClick={() => page(-1)}
          aria-label={m.board_scroll_up()}
        >
          <HugeiconsIcon icon={ArrowUp01Icon} />
        </button>
      ) : null}
      {below ? (
        <button
          className="table-page bottom-1"
          type="button"
          onClick={() => page(1)}
          aria-label={m.board_scroll_down()}
        >
          <HugeiconsIcon icon={ArrowDown01Icon} />
        </button>
      ) : null}
    </>
  );
}

export function GameBoardTable({
  table,
  players,
  canCompose,
  viewerPlayerId,
  openingTurn = false,
  invalidCompositionIds = new Set<string>(),
  invalidEntryKeys = new Set<string>(),
  showNewCompositionDropCue = false,
}: {
  table: ReturnType<typeof boardTableState>;
  players: PlayerSnapshot[];
  canCompose: boolean;
  viewerPlayerId?: string;
  openingTurn?: boolean;
  invalidCompositionIds?: Set<string>;
  invalidEntryKeys?: Set<string>;
  showNewCompositionDropCue?: boolean;
}) {
  const shouldReduceMotion = useShouldReduceMotion();
  const { newCompositions, activity: turnActivity } = table;
  const draftSectionRef = useRef<HTMLDivElement>(null);
  const previousNewCompositionCountRef = useRef(newCompositions.length);
  const active = use(BoardDrag);
  const isOverNewCompositionBoard = active?.over === NEW_COMPOSITION_DROP_ID;
  const isDraggingHandCard = Boolean(active?.card);

  useEffect(() => {
    const previousCount = previousNewCompositionCountRef.current;
    previousNewCompositionCountRef.current = newCompositions.length;

    if (newCompositions.length <= previousCount && !showNewCompositionDropCue) {
      return;
    }

    draftSectionRef.current?.lastElementChild?.scrollIntoView?.({
      behavior: shouldReduceMotion || showNewCompositionDropCue ? "auto" : "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [newCompositions.length, shouldReduceMotion, showNewCompositionDropCue]);

  return (
    <div
      data-drop-id={canCompose ? NEW_COMPOSITION_DROP_ID : undefined}
      data-onboarding-target="table"
      data-over={isOverNewCompositionBoard || undefined}
      className="table-surface"
    >
      {canCompose && isDraggingHandCard && isOverNewCompositionBoard ? (
        <div aria-hidden="true" className="table-guide" />
      ) : null}
      <TableScrollArea>
        <TableCompositionsSection
          tableCompositions={table.compositions}
          activityByIndex={table.activityByIndex}
          openingTurn={openingTurn}
          players={players}
          canCompose={canCompose && !showNewCompositionDropCue}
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
          invalidCompositionIds={invalidCompositionIds}
          showNewCompositionDropCue={showNewCompositionDropCue}
        />
      </TableScrollArea>
    </div>
  );
}
