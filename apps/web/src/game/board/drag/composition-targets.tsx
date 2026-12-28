import { use } from "react";
import { BoardSelection } from "#/game/board/selection-context";
import { m } from "#/paraglide/messages.js";
import type { HandEntry } from "#/game/cards/card";
import { AnimatePresence, motion } from "motion/react";
import { tableCompositionEdgeDropId, tableCompositionJokerDropId } from "./drop-targets";
import { GameBoardDraftDropZone } from "#/game/board/drafts/draft-drop-zone";
import { GameCard, type GameCardProps } from "#/game/cards/game-card";
import { SortableCard } from "./card-input";
import {
  spectatorCardEnter,
  spectatorCardExit,
  spectatorCardExitTransition,
  spectatorCardTransition,
  spectatorCardVisible,
} from "#/game/board/motion/spectator-card-motion";
import { cn } from "#/lib/utils";

export function CompositionEdgeDraftZone({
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

export function CompositionAction({
  placement,
  label,
  onClick,
}: {
  placement: "start" | "end" | "draft" | "joker";
  label: string;
  onClick: () => void;
}) {
  const edge = placement === "start" || placement === "end";
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      data-edge={edge ? placement : undefined}
      className={cn(
        "pointer-events-auto grid size-8 place-items-center rounded-circle text-(length:--text-plus)/none font-extrabold shadow-tide after:absolute after:-inset-1",
        placement === "joker"
          ? "absolute top-1/2 left-1/2 z-2 -translate-1/2 bg-action text-action-foreground"
          : "bg-card text-brand",
        placement === "draft" &&
          "absolute top-[60%] right-0 z-2 translate-x-[35%] -translate-y-1/2",
        edge &&
          "relative tight-board:in-data-busy:size-7 tight-board:in-data-busy:text-lg/none tight-board:in-data-busy:shadow-tide-sm",
      )}
    >
      +
    </button>
  );
}

function DropMarker({ visible, active }: { visible: boolean; active: boolean }) {
  return (
    <span
      className={cn(
        "drop-marker pointer-events-none grid aspect-square w-6.5 place-items-center rounded-circle border-2 text-(length:--text-plus)/none font-extrabold",
        visible || active ? "opacity-100" : "scale-80 opacity-0",
        active
          ? "scale-115 border-pearl bg-ink text-pearl outline-3 outline-action"
          : "border-ink bg-pearl text-ink",
      )}
      aria-hidden="true"
      data-active={active || undefined}
      data-visible={visible || undefined}
    >
      +
    </span>
  );
}

export function CompositionEdgeDropTarget({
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
        "tight-board:in-data-busy:top-[60%] tight-board:in-data-busy:w-7",
        edge === "start"
          ? "left-0 -translate-x-1/2 tight-board:in-data-busy:left-1.5"
          : "right-0 translate-x-1/2 tight-board:in-data-busy:right-1.5",
        active ? "pointer-events-auto" : null,
      )}
    >
      {showButton && selection ? (
        <CompositionAction
          placement={edge}
          label={label({ number: compositionIndex + 1 })}
          onClick={() => selection.place({ type: "table", target: { compositionIndex, edge } })}
        />
      ) : (
        <DropMarker visible={visible} active={active} />
      )}
    </GameBoardDraftDropZone>
  );
}

export function JokerReclaimDropTarget({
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
      >
        <DropMarker visible={visible} active={highlighted} />
      </div>
    </GameBoardDraftDropZone>
  );
}
