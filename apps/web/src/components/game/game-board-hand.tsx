import type { CSSProperties } from "react";
import { type HandEntry } from "#/components/game/card";
import { GameBoardDraftDropZone } from "#/components/game/game-board-draft-drop-zone";
import { HAND_DROP_ID } from "#/components/game/board-drop-targets";
import { SortableCard } from "#/components/game/game-card-input";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "#/components/ui/empty";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/paraglide/messages.js";

type GameBoardHandProps = {
  hasGame: boolean;
  hasDraftedCompositions: boolean;
  availableHandEntries: HandEntry[];
  revealedHandKey?: string;
};

function HandState({
  children,
  loading = false,
}: {
  children: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <Empty>
      <EmptyHeader>
        {loading ? (
          <EmptyMedia variant="icon">
            <Spinner />
          </EmptyMedia>
        ) : null}
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function GameBoardHand({
  hasGame,
  hasDraftedCompositions,
  availableHandEntries,
  revealedHandKey,
}: GameBoardHandProps) {
  const count = availableHandEntries.length;
  const compactCount = count > 7 ? Math.ceil(count / 2) : count;
  return (
    <div data-onboarding-target="hand" className="hand-zone">
      {hasGame ? (
        <GameBoardDraftDropZone id={HAND_DROP_ID} className="hand-drop">
          {availableHandEntries.length ? (
            <div
              data-board-scroll=""
              className="hand-scroll no-scrollbar touch-pan-x overflow-x-auto overflow-y-hidden overscroll-none"
            >
              <div
                data-onboarding-target="hand-cards"
                className="hand-fan mx-auto w-max"
                style={{ "--count": count, "--compact-count": compactCount } as CSSProperties}
              >
                {availableHandEntries.map((entry, index) => {
                  const lastRow = index >= compactCount;
                  const rowCount = lastRow ? count - compactCount : compactCount;
                  const offset = index - (count - 1) / 2;
                  const compactOffset = (index % compactCount) - (rowCount - 1) / 2;
                  return (
                    <div
                      key={entry.key}
                      className="hand-cell"
                      data-hand-key={entry.key}
                      style={
                        {
                          "--offset": offset,
                          "--compact-offset": compactOffset,
                          "--row-shift": lastRow && rowCount < compactCount ? 0.5 : 0,
                        } as CSSProperties
                      }
                    >
                      <SortableCard
                        card={entry.card}
                        size="hand"
                        id={entry.key}
                        className={entry.key === revealedHandKey ? "invisible" : undefined}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <HandState>
              {hasDraftedCompositions ? m.all_cards_staged() : m.no_cards_in_hand()}
            </HandState>
          )}
        </GameBoardDraftDropZone>
      ) : (
        <HandState loading>{m.waiting_game_snapshot()}</HandState>
      )}
    </div>
  );
}
