import { keyedCards, type HandEntry } from "#/components/game/card";
import { useCompositionDrop } from "#/components/game/board-dnd";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import { AnimatePresence, motion } from "motion/react";
import {
  tableCompositionEdgeDropId,
  tableCompositionJokerDropId,
} from "#/components/game/board-drop-targets";
import { type CompositionSnapshot, type PlayerSnapshot } from "@compositions/protocol";
import { GameBoardDraftDropZone } from "#/components/game/game-board-draft-drop-zone";
import { GameCard, type GameCardProps } from "#/components/game/game-card";
import { SortableCard } from "#/components/game/game-card-input";
import { isCompleteDraftComposition } from "#/components/game/game-card-utils";
import {
  canReclaimJokerWithCard,
  cardsWithTableDraft,
  type TableDraftPlan,
} from "#/components/game/table-draft";
import {
  AddActivityLabel,
  NewActivityLabel,
  ReclaimActivityLabel,
} from "#/components/game/game-view-utils";
import {
  spectatorCardEnter,
  spectatorCardExit,
  spectatorCardExitTransition,
  spectatorCardTransition,
  spectatorCardVisible,
} from "#/components/game/spectator-card-motion";
import { cn } from "#/lib/utils";

function CompositionEdgeDraftZone({
  entries,
  interactive,
  animate,
  players,
  playerId,
  invalidEntryKeys,
  complete,
  overlapFirst,
}: {
  entries: HandEntry[];
  interactive: boolean;
  animate: boolean;
  players: PlayerSnapshot[];
  playerId?: string;
  invalidEntryKeys: Set<string>;
  complete: boolean;
  overlapFirst: boolean;
}) {
  const cards = entries.map((entry, index) => {
    const attributes = {
      "data-composition-card-wrap": true,
      "data-card-rank": entry.card.rank,
      "data-card-suit": entry.card.suit,
      "data-card-joker": entry.card.isJoker || undefined,
      "data-composition-card-overlap": complete && (overlapFirst || index > 0) ? "true" : undefined,
    };
    const props: GameCardProps = {
      card: entry.card,
      decoration: {
        highlight: "addition",
        label: (
          <AddActivityLabel
            players={players}
            playerId={playerId}
            offsetClassName="translate-y-0.5"
          />
        ),
      },
      invalid: invalidEntryKeys.has(entry.key),
    };

    if (interactive) {
      return (
        <div key={entry.key} {...attributes}>
          <SortableCard {...props} id={entry.key} />
        </div>
      );
    }
    return (
      <motion.div
        key={entry.key}
        {...attributes}
        layout="position"
        initial={animate ? spectatorCardEnter : false}
        animate={animate ? spectatorCardVisible : undefined}
        exit={
          animate ? { ...spectatorCardExit, transition: spectatorCardExitTransition } : undefined
        }
        transition={spectatorCardTransition}
        data-spectator-card-motion={animate ? "addition" : undefined}
      >
        <GameCard {...props} />
      </motion.div>
    );
  });

  return (
    <div
      data-slot="composition-edge-draft-zone"
      className={entries.length === 0 || complete ? "contents" : "flex shrink-0 items-center gap-2"}
    >
      {interactive ? (
        <SortableContext
          items={entries.map((entry) => entry.key)}
          strategy={horizontalListSortingStrategy}
        >
          {cards}
        </SortableContext>
      ) : (
        <AnimatePresence initial={false} mode="popLayout">
          {cards}
        </AnimatePresence>
      )}
    </div>
  );
}

function CompositionEdgeDropTarget({
  compositionIndex,
  edge,
  visible,
  active,
}: {
  compositionIndex: number;
  edge: "start" | "end";
  visible: boolean;
  active: boolean;
}) {
  const edgeDropId = tableCompositionEdgeDropId(compositionIndex, edge);

  return (
    <GameBoardDraftDropZone
      id={edgeDropId}
      activeClassName={null}
      className={cn(
        "pointer-events-none absolute top-1/2 z-20 flex h-28 w-12 -translate-y-1/2 items-center justify-center overflow-visible",
        edge === "start" ? "left-0 -translate-x-1/2" : "right-0 translate-x-1/2",
        active ? "pointer-events-auto" : null,
      )}
    >
      <div className="pointer-events-none relative flex h-full w-full items-center justify-center">
        <div
          className={cn(
            "absolute top-1/2 left-1/2 h-16 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-150",
            active ? "bg-primary/80 ring-1 ring-background" : "bg-transparent",
          )}
        />
        <span
          className={cn(
            "absolute flex size-5 items-center justify-center rounded-full shadow-sm backdrop-blur-sm transition duration-150",
            "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
            visible ? "opacity-100" : "opacity-0",
            active
              ? "border border-primary/80 bg-primary text-primary-foreground opacity-100"
              : "border border-border/60 bg-background/90 text-muted-foreground",
          )}
        >
          +
        </span>
      </div>
    </GameBoardDraftDropZone>
  );
}

function JokerReclaimDropTarget({
  compositionIndex,
  jokerIndex,
  active,
  visible,
}: {
  compositionIndex: number;
  jokerIndex: number;
  active: boolean;
  visible: boolean;
}) {
  const jokerDropId = tableCompositionJokerDropId(compositionIndex, jokerIndex);
  const highlighted = active && visible;

  return (
    <GameBoardDraftDropZone
      id={jokerDropId}
      activeClassName={null}
      className={cn(
        "pointer-events-none absolute inset-0 z-10 rounded-2xl transition-colors",
        highlighted ? "pointer-events-auto" : null,
      )}
    >
      <div
        className={cn(
          "flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed backdrop-blur-card transition duration-150",
          visible ? "opacity-100" : "opacity-0",
          highlighted
            ? "scale-102 border-primary/80 bg-primary/14 ring-1 ring-primary/20"
            : "border-primary/35 bg-primary/6",
        )}
      />
    </GameBoardDraftDropZone>
  );
}

export function CompositionRow({
  composition,
  index,
  draft,
  players,
  stagedEntryPlayerId,
  stagedEntriesInteractive = true,
  animateStagedEntries = !stagedEntriesInteractive,
  dropTargetsEnabled = false,
  activity,
  invalidEntryKeys = new Set<string>(),
}: {
  composition: CompositionSnapshot;
  index: number;
  draft?: TableDraftPlan;
  players: PlayerSnapshot[];
  stagedEntryPlayerId?: string;
  stagedEntriesInteractive?: boolean;
  animateStagedEntries?: boolean;
  dropTargetsEnabled?: boolean;
  activity?: {
    kind?: string;
    playerId?: string;
    cardActivities?: Record<number, { kind: string; playerId: string }>;
  };
  invalidEntryKeys?: Set<string>;
}) {
  const { setNodeRef, isOver, hovering, startActive, endActive, activeJokerIndex, draggedCard } =
    useCompositionDrop(index, dropTargetsEnabled);
  const compositionCards = keyedCards(composition.cards);
  const reclaimByJokerIndex = new Map(
    draft?.reclaims.map((reclaim) => [reclaim.jokerIndex, reclaim]),
  );
  const cardActivities = activity?.cardActivities ?? {};
  const isNewComposition = activity?.kind === "new_composition";

  const additionsAtStart =
    draft?.additions.find((addition) => addition.insertIndex === 0)?.entries ?? [];
  const additionsAtEnd =
    draft?.additions.flatMap((addition) => (addition.insertIndex === 0 ? [] : addition.entries)) ??
    [];
  const complete =
    (!draft && composition.complete) ||
    isCompleteDraftComposition(
      draft ? cardsWithTableDraft(composition, draft) : composition.cards,
      composition.type,
    );
  return (
    <div
      ref={setNodeRef}
      data-over={isOver}
      data-completed-composition={complete || undefined}
      className={cn(
        "relative flex min-w-0 flex-col overflow-visible rounded-3xl border border-border/70 bg-muted/20 p-2 xl:p-3",
        isNewComposition ? "border-primary/70 bg-primary/5" : null,
      )}
    >
      {isNewComposition ? (
        <div className="mb-1.5 flex min-h-5 items-center xl:mb-2.5">
          <NewActivityLabel players={players} playerId={activity?.playerId} />
        </div>
      ) : null}

      <div className="relative w-fit max-w-none overflow-visible xl:mx-auto xl:max-w-full">
        {dropTargetsEnabled ? (
          <CompositionEdgeDropTarget
            compositionIndex={index}
            edge="start"
            visible={hovering}
            active={startActive}
          />
        ) : null}

        <div
          className="composition-card-track flex w-fit max-w-none flex-nowrap items-center justify-start gap-2 overflow-visible xl:max-w-full xl:flex-wrap xl:justify-center xl:gap-3"
          data-complete={complete}
        >
          {additionsAtStart.length > 0 || !stagedEntriesInteractive ? (
            <CompositionEdgeDraftZone
              entries={additionsAtStart}
              interactive={stagedEntriesInteractive}
              animate={animateStagedEntries}
              players={players}
              playerId={stagedEntryPlayerId}
              invalidEntryKeys={invalidEntryKeys}
              complete={complete}
              overlapFirst={false}
            />
          ) : null}

          {compositionCards.map(({ card, index: cardIndex, key }) => {
            const reclaim = reclaimByJokerIndex.get(cardIndex);
            const cardActivity = cardActivities[cardIndex];
            const submittedHighlight =
              !isNewComposition && cardActivity
                ? cardActivity.kind === "joker_reclaim"
                  ? "joker_reclaim"
                  : "addition"
                : undefined;
            const highlight = submittedHighlight ?? (reclaim ? "joker_reclaim" : undefined);
            const Label = highlight === "joker_reclaim" ? ReclaimActivityLabel : AddActivityLabel;
            const previewCard = reclaim?.replacementEntry.card ?? card;
            const cardProps: GameCardProps = {
              card: previewCard,
              decoration: highlight
                ? {
                    highlight,
                    label: (
                      <Label
                        players={players}
                        playerId={cardActivity?.playerId ?? stagedEntryPlayerId}
                        offsetClassName="translate-y-0.5"
                      />
                    ),
                  }
                : undefined,
              invalid: reclaim && invalidEntryKeys.has(reclaim.replacementEntry.key),
            };
            const renderedCard =
              reclaim && stagedEntriesInteractive ? (
                <SortableCard {...cardProps} id={reclaim.replacementEntry.key} />
              ) : (
                <GameCard {...cardProps} />
              );

            return (
              <div
                key={key}
                className="flex flex-col items-center gap-1"
                data-composition-card-wrap
                data-card-rank={previewCard.rank}
                data-card-suit={previewCard.suit}
                data-card-joker={previewCard.isJoker || undefined}
                data-composition-card-overlap={
                  complete && (additionsAtStart.length > 0 || cardIndex > 0) ? "true" : undefined
                }
              >
                <div className={cn("relative", stagedEntriesInteractive ? null : "grid")}>
                  {card.isJoker && draggedCard ? (
                    <JokerReclaimDropTarget
                      compositionIndex={index}
                      jokerIndex={cardIndex}
                      active={activeJokerIndex === cardIndex}
                      visible={
                        hovering && canReclaimJokerWithCard(composition, cardIndex, draggedCard)
                      }
                    />
                  ) : null}

                  {animateStagedEntries ? (
                    <AnimatePresence initial={false}>
                      <motion.div
                        key={reclaim ? `reclaim-${reclaim.replacementEntry.key}` : `table-${key}`}
                        className="col-start-1 row-start-1"
                        initial={spectatorCardEnter}
                        animate={spectatorCardVisible}
                        exit={{
                          ...spectatorCardExit,
                          transition: spectatorCardExitTransition,
                        }}
                        transition={spectatorCardTransition}
                        data-spectator-card-motion={reclaim ? "joker-reclaim" : undefined}
                      >
                        {renderedCard}
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    renderedCard
                  )}
                </div>
              </div>
            );
          })}

          {additionsAtEnd.length > 0 || !stagedEntriesInteractive ? (
            <CompositionEdgeDraftZone
              entries={additionsAtEnd}
              interactive={stagedEntriesInteractive}
              animate={animateStagedEntries}
              players={players}
              playerId={stagedEntryPlayerId}
              invalidEntryKeys={invalidEntryKeys}
              complete={complete}
              overlapFirst
            />
          ) : null}
        </div>

        {dropTargetsEnabled ? (
          <CompositionEdgeDropTarget
            compositionIndex={index}
            edge="end"
            visible={hovering}
            active={endActive}
          />
        ) : null}
      </div>
    </div>
  );
}
