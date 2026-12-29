import { useDraftSort } from "#/game/board/drag/drag-store";
import { draftCompositionDropId } from "#/game/board/drag/drop-targets";
import { compose, minimumOpeningPoints } from "@compositions/game";
import { AnimatePresence, motion } from "motion/react";
import { use, type ReactNode, type RefObject } from "react";
import type { DraftedCompositionView } from "./views";
import type { DraftCompositionSnapshot, PlayerSnapshot } from "@compositions/protocol";
import { GameBoardDraftDropZone } from "./draft-drop-zone";
import { GameCard } from "#/game/cards/game-card";
import { SortableCard } from "#/game/board/drag/card-input";
import type { ScoredDraft } from "#/game/board/table-state";
import {
  spectatorCardEnter,
  spectatorCardExit,
  spectatorCardExitTransition,
  spectatorCardTransition,
  spectatorCardVisible,
  spectatorCompositionEnter,
  spectatorCompositionExit,
} from "#/game/board/motion/spectator-card-motion";
import { CompositionAction } from "#/game/board/drag/composition-targets";
import { NewActivityLabel } from "#/game/board/activity-labels";
import { Badge } from "#/components/ui/badge";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { BoardSelection } from "#/game/board/selection-context";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const draftPanel = cn(
  "table-draft w-fit flex-none rounded-chip border border-dashed border-draft-border bg-draft px-3 pt-2 pb-3 in-data-staging:relative",
  "compact-draft:mx-draft-gutter compact-draft:px-2 compact-draft:pt-draft-top compact-draft:pb-2",
  "board-landscape:in-data-staging:pt-0.5 board-landscape:in-data-staging:pb-1.5",
);

const draftTrack = "composition-card-track in-data-staging:mx-auto";

function DraftTotal({ points, opening }: { points: number | null; opening: boolean }) {
  return (
    <div className="flex min-h-5 shrink-0 items-center justify-center" role="status">
      <Badge variant="draft" data-draft-total="">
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

function DraftHeader({
  players,
  playerId,
  points,
  children,
}: {
  players: PlayerSnapshot[];
  playerId?: string;
  points: number | null;
  children?: ReactNode;
}) {
  return (
    <div
      data-composition-label="draft"
      className="mx-auto mb-tag flex h-6 w-fit items-center justify-between gap-composition rounded-full bg-card px-1 text-brand compact-draft:mb-1 compact-draft:gap-draft-label"
    >
      <NewActivityLabel players={players} playerId={playerId} />
      {children}
      <Badge variant="plain">
        {points === null ? (
          <span title={m.complete_composition_points()}>?</span>
        ) : (
          <AnimatedNumber value={points} />
        )}{" "}
        {m.points_unit()}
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
    <div className={draftPanel} data-completed-composition={complete || undefined}>
      <DraftHeader players={players} playerId={playerId} points={pointTotal} />
      <div className={draftTrack} data-complete={complete}>
        <AnimatePresence initial={false} mode="popLayout">
          {composition.displayEntries.map(({ card, key }, cardIndex) => (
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
  const dropId = draftCompositionDropId(composition.id);
  const sort = useDraftSort(dropId, composition.displayEntries);
  const canAdd =
    selection?.selected.length &&
    compose(
      [...composition.entries, ...selection.selected].map((entry) => entry.card),
      undefined,
      true,
    );
  return (
    <div className="w-fit rounded-3xl">
      <GameBoardDraftDropZone
        id={dropId}
        completedComposition={complete}
        className={cn(
          draftPanel,
          "aria-invalid:border-ruby aria-invalid:bg-draft-invalid aria-invalid:border-solid aria-invalid:ring-2 aria-invalid:ring-ruby",
          "data-[over=true]:border-pearl data-[over=true]:bg-draft-hover",
        )}
        invalid={invalid}
      >
        <DraftHeader players={players} points={pointTotal}>
          {canAdd ? (
            <CompositionAction
              placement="draft"
              label={m.board_add_draft({ number })}
              onClick={() => selection.place({ type: "draft", id: composition.id })}
            />
          ) : null}
        </DraftHeader>

        <div className={draftTrack} data-complete={complete} data-sorting={sort ? true : undefined}>
          {composition.displayEntries.map((entry, entryIndex) => (
            <div
              key={entry.key}
              // Keep a focused card from covering its neighbor's rank after Escape.
              className="isolate"
              data-draft-slot=""
              data-drop-id={entry.key}
              data-draft-gap={sort?.to === entryIndex || undefined}
              data-shift={
                sort && entryIndex > sort.from && entryIndex <= sort.to
                  ? "left"
                  : sort && entryIndex < sort.from && entryIndex >= sort.to
                    ? "right"
                    : undefined
              }
              data-composition-card-wrap
              data-card-rank={entry.card.rank}
              data-card-suit={entry.card.suit}
              data-card-joker={entry.card.isJoker || undefined}
              data-composition-card-overlap={complete && entryIndex > 0 ? "true" : undefined}
            >
              <SortableCard card={entry.card} id={entry.key} dropTarget={false} />
            </div>
          ))}
        </div>
      </GameBoardDraftDropZone>
    </div>
  );
}

export function DraftCompositionsSection({
  sectionRef,
  opening,
  total,
  stagedNewDrafts,
  newCompositions,
  players,
  turnPlayerId,
  animateStagedDrafts,
  invalidCompositionIds,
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
}) {
  return (
    <div
      ref={sectionRef}
      className="draft-sets flex flex-none flex-wrap items-center justify-center-safe p-1 empty:hidden"
    >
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
