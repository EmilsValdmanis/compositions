import { use } from "react";
import { keyedCards, canReclaimJokerWithCard } from "@compositions/game";
import { placements, previewGroup } from "./drafts/placement";
import { Button } from "#/components/ui/button";
import { BoardSelection } from "./selection-context";
import { m } from "#/paraglide/messages.js";
import { cardName } from "#/game/cards/card-name";
import { getLocale } from "#/paraglide/runtime.js";
import { useCompositionDrop } from "#/game/board/drag/drag-store";
import { AnimatePresence, motion } from "motion/react";
import type { CompositionSnapshot, PlayerSnapshot } from "@compositions/protocol";
import { GameCard, type GameCardProps } from "#/game/cards/game-card";
import { SortableCard } from "#/game/board/drag/card-input";
import { type TableDraftPlan } from "#/game/board/drafts/table-draft";
import { AddActivityLabel, NewActivityLabel, ReclaimActivityLabel } from "./activity-labels";
import {
  spectatorCardEnter,
  spectatorCardExit,
  spectatorCardExitTransition,
  spectatorCardTransition,
  spectatorCardVisible,
} from "#/game/board/motion/spectator-card-motion";
import { cn } from "#/lib/utils";
import {
  CompositionAction,
  CompositionEdgeDraftZone,
  CompositionEdgeDropTarget,
  JokerReclaimDropTarget,
} from "#/game/board/drag/composition-targets";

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
  const preview = previewGroup(composition, draft);
  const complete = preview?.complete ?? false;
  // A staged third suit resolves an ambiguous set joker. Runs keep their original assignments.
  const stagedSet = draft && preview?.type === "set" ? preview : undefined;
  const jokerSource = stagedSet ?? composition;
  const replacement = draggedCard ?? selectedCard;
  const choices =
    dropTargetsEnabled && selection?.selected.length
      ? placements(composition, draft, selection.selected)
      : [];
  const unique = choices.length === 1 ? choices[0] : undefined;
  const high = choices[0];
  const low = choices.at(-1);
  const onStart = high?.start.length ? () => selection?.placeOnTable(index, high) : undefined;
  const onEnd = low?.end.length ? () => selection?.placeOnTable(index, low) : undefined;
  const dragChoices =
    draggedCard && hovering
      ? placements(composition, draft, [{ key: "drag", card: draggedCard, sourceIndex: -1 }])
      : [];

  return (
    <div
      data-drop-id={dropId}
      data-over={isOver}
      data-completed-composition={complete || undefined}
      className="composition-row relative flex w-max flex-col items-center gap-1.5 board-landscape:in-data-busy:gap-0.75"
    >
      {isNewComposition ? (
        <NewActivityLabel players={players} playerId={activity?.playerId} />
      ) : null}

      <div className="composition-cards relative w-fit max-w-none overflow-visible xl:mx-auto xl:max-w-full">
        {dropTargetsEnabled ? (
          <CompositionEdgeDropTarget
            compositionIndex={index}
            edge="start"
            onPlace={onStart}
            visible={hovering && dragChoices.some((choice) => choice.start.length)}
            active={dragChoices.length === 1 ? Boolean(dragChoices[0]?.start.length) : startActive}
          />
        ) : null}

        {unique && selection ? (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            data-place-composition=""
            className="absolute inset-0 z-1 cursor-pointer rounded-card"
            onClick={() => selection.placeOnTable(index, unique)}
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
            const slot = stagedSet ? cardIndex + prepended.length : cardIndex;
            const options = previewCard.isJoker && jokerSource.jokerRepresentations?.[slot];
            const canReclaim =
              !reclaim && replacement && canReclaimJokerWithCard(jokerSource, slot, replacement);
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
                  {dropTargetsEnabled && selectedCard && canReclaim ? (
                    <CompositionAction
                      placement="joker"
                      label={m.board_take_joker({ number: index + 1 })}
                      onClick={() =>
                        selection?.place({
                          type: "table",
                          target: { compositionIndex: index, jokerIndex: cardIndex },
                        })
                      }
                    />
                  ) : null}
                  {card.isJoker && draggedCard ? (
                    <JokerReclaimDropTarget
                      compositionIndex={index}
                      jokerIndex={cardIndex}
                      active={activeJokerIndex === cardIndex}
                      visible={hovering && !!canReclaim}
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
            onPlace={onEnd}
            visible={hovering && dragChoices.some((choice) => choice.end.length)}
            active={dragChoices.length === 1 ? Boolean(dragChoices[0]?.end.length) : endActive}
          />
        ) : null}
      </div>

      {choices.length > 2 ? (
        <div className="flex items-center gap-1">
          {choices.slice(1, -1).map((choice) => (
            <Button
              key={choice.start.length}
              variant="raised"
              size="xs"
              aria-label={m.board_split_run({ high: choice.start.length, low: choice.end.length })}
              onClick={() => selection?.placeOnTable(index, choice)}
            >
              ← {choice.start.length} · {choice.end.length} →
            </Button>
          ))}
        </div>
      ) : null}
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
