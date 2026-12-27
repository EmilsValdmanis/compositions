import { use } from "react";
import { BoardSelection } from "./use-board-selection";
import { m } from "#/paraglide/messages.js";
import { keyedCards, type HandEntry } from "#/components/game/card";
import { cardName } from "./game-card-utils";
import { getLocale } from "#/paraglide/runtime.js";
import { useCompositionDrop } from "#/components/game/board-dnd";
import { AnimatePresence, motion } from "motion/react";
import {
  tableCompositionEdgeDropId,
  tableCompositionJokerDropId,
} from "#/components/game/board-drop-targets";
import { type CompositionSnapshot, type PlayerSnapshot } from "@compositions/protocol";
import { GameBoardDraftDropZone } from "#/components/game/game-board-draft-drop-zone";
import { GameCard, type GameCardProps } from "#/components/game/game-card";
import { SortableCard } from "#/components/game/game-card-input";
import {
  isCompleteDraftComposition,
  isValidDraftComposition,
} from "#/components/game/game-card-utils";
import {
  canReclaimJokerWithCard,
  cardsWithTableDraft,
  planTableDraft,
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
  invalidEntryKeys,
  complete,
  overlapFirst,
}: {
  entries: HandEntry[];
  interactive: boolean;
  animate: boolean;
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
      decoration: { highlight: "addition" },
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
        cards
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
  showButton,
  visible,
  active,
}: {
  compositionIndex: number;
  edge: "start" | "end";
  showButton: boolean;
  visible: boolean;
  active: boolean;
}) {
  const edgeDropId = tableCompositionEdgeDropId(compositionIndex, edge);
  const selection = use(BoardSelection);
  const label = edge === "start" ? m.board_add_start : m.board_add_end;

  return (
    <GameBoardDraftDropZone
      id={edgeDropId}
      className={cn(
        "pointer-events-none absolute top-1/2 z-20 flex h-full w-9 -translate-y-1/2 items-center justify-center overflow-visible",
        edge === "start"
          ? "edge-start left-0 -translate-x-1/2"
          : "edge-end right-0 translate-x-1/2",
        active ? "pointer-events-auto" : null,
      )}
    >
      {showButton && selection ? (
        <button
          className="draft-add"
          data-edge={edge}
          type="button"
          aria-label={label({ number: compositionIndex + 1 })}
          onClick={() => selection.place({ type: "table", target: { compositionIndex, edge } })}
        >
          +
        </button>
      ) : (
        <span
          className="drop-marker"
          aria-hidden="true"
          data-active={active || undefined}
          data-visible={visible || undefined}
        >
          +
        </span>
      )}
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
      className={cn(
        "pointer-events-none absolute inset-0 z-10 rounded-2xl transition-colors",
        highlighted ? "pointer-events-auto" : null,
      )}
    >
      <div
        className={cn(
          "flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed transition duration-150",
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
  const { dropId, isOver, hovering, startActive, endActive, activeJokerIndex, draggedCard } =
    useCompositionDrop(index, dropTargetsEnabled);
  const selection = use(BoardSelection);
  const selectedCard = selection?.selected.length === 1 ? selection.selected[0]?.card : undefined;
  // Key before reversing so joker targets and activity keep their server indices.
  const descending = composition.type === "run";
  const compositionCards = keyedCards(composition.cards);
  if (descending) compositionCards.reverse();
  const reclaimByJokerIndex = new Map(
    draft?.reclaims.map((reclaim) => [reclaim.jokerIndex, reclaim]),
  );
  const isNewComposition = activity?.kind === "new_composition";
  const cardActivities = isNewComposition ? {} : (activity?.cardActivities ?? {});
  // One player acts per turn. Keep highlights on the cards, but give each
  // action a single caption in the layout below the entire group.
  const changes = Object.values(cardActivities);
  const addition = changes.find((change) => change.kind !== "joker_reclaim");
  const jokerReclaim = changes.find((change) => change.kind === "joker_reclaim");

  const prepended = draft?.additions.find((addition) => addition.insertIndex === 0)?.entries ?? [];
  const appended =
    draft?.additions.flatMap((addition) => (addition.insertIndex === 0 ? [] : addition.entries)) ??
    [];
  const additionsAtStart = descending ? appended.toReversed() : prepended;
  const additionsAtEnd = descending ? prepended.toReversed() : appended;
  const currentCards = draft ? cardsWithTableDraft(composition, draft) : composition.cards;
  const complete = draft
    ? isCompleteDraftComposition(currentCards, composition.type)
    : composition.complete;
  // Only surface tap shortcuts on matching groups. Drag targets stay in
  // place so a player can still build a draft in any order.
  const selected = selection?.selected;
  const showAdd = Boolean(
    dropTargetsEnabled &&
    selected?.length &&
    isValidDraftComposition(
      composition.type === "set" && !draft && composition.cards.some((card) => card.isJoker)
        ? cardsWithTableDraft(composition, planTableDraft(composition, { entries: selected }))
        : [...currentCards, ...selected.map((entry) => entry.card)],
      composition.type,
    ),
  );

  return (
    <div
      data-drop-id={dropId}
      data-over={isOver}
      data-completed-composition={complete || undefined}
      className="composition-row"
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
            showButton={showAdd && composition.type === "run"}
            visible={hovering}
            active={startActive}
          />
        ) : null}

        <div className="composition-card-track" data-complete={complete}>
          {additionsAtStart.length > 0 || !stagedEntriesInteractive ? (
            <CompositionEdgeDraftZone
              entries={additionsAtStart}
              interactive={stagedEntriesInteractive}
              animate={animateStagedEntries}
              invalidEntryKeys={invalidEntryKeys}
              complete={complete}
              overlapFirst={false}
            />
          ) : null}

          {compositionCards.map(({ card, index: cardIndex, key }, displayIndex) => {
            const reclaim = reclaimByJokerIndex.get(cardIndex);
            const cardActivity = cardActivities[cardIndex];
            const highlight = cardActivity
              ? cardActivity.kind === "joker_reclaim"
                ? "joker_reclaim"
                : "addition"
              : reclaim
                ? "joker_reclaim"
                : undefined;
            const previewCard = reclaim?.replacementEntry.card ?? card;
            const options = previewCard.isJoker && composition.jokerRepresentations?.[cardIndex];
            const cardProps: GameCardProps = {
              card: previewCard,
              screenReaderLabel:
                options && options.length
                  ? m.joker_represents({
                      cards: new Intl.ListFormat(getLocale(), { type: "disjunction" }).format(
                        options.map(cardName),
                      ),
                    })
                  : undefined,
              decoration: { highlight },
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
                  complete && (additionsAtStart.length > 0 || displayIndex > 0) ? "true" : undefined
                }
              >
                <div className={cn("relative", stagedEntriesInteractive ? null : "grid")}>
                  {dropTargetsEnabled &&
                  !reclaim &&
                  card.isJoker &&
                  selectedCard &&
                  canReclaimJokerWithCard(composition, cardIndex, selectedCard) ? (
                    <button
                      className="joker-target"
                      type="button"
                      aria-label={m.board_take_joker({ number: index + 1 })}
                      onClick={() =>
                        selection?.place({
                          type: "table",
                          target: { compositionIndex: index, jokerIndex: cardIndex },
                        })
                      }
                    >
                      +
                    </button>
                  ) : null}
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
            showButton={showAdd}
            visible={hovering}
            active={endActive}
          />
        ) : null}
      </div>

      {addition || additionsAtStart.length > 0 || additionsAtEnd.length > 0 ? (
        <AddActivityLabel players={players} playerId={addition?.playerId ?? stagedEntryPlayerId} />
      ) : null}
      {jokerReclaim || reclaimByJokerIndex.size > 0 ? (
        <ReclaimActivityLabel
          players={players}
          playerId={jokerReclaim?.playerId ?? stagedEntryPlayerId}
        />
      ) : null}
    </div>
  );
}
