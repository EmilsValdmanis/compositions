import { type HandEntry } from "#/components/game/card";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import { GameBoardDraftDropZone } from "#/components/game/game-board-draft-drop-zone";
import { HAND_DROP_ID } from "#/components/game/board-drop-targets";
import { SortableCard } from "#/components/game/game-card-input";
import { Card } from "#/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "#/components/ui/empty";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/paraglide/messages.js";

type GameBoardHandProps = {
  hasGame: boolean;
  isSpectating: boolean;
  hasDraftedCompositions: boolean;
  availableHandEntries: HandEntry[];
  sortableIds: string[];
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
  isSpectating,
  hasDraftedCompositions,
  availableHandEntries,
  sortableIds,
  revealedHandKey,
}: GameBoardHandProps) {
  return (
    <Card data-onboarding-target="hand" size="sm" className="min-h-0 shrink-0">
      {isSpectating ? (
        <HandState>{m.spectator_hand_hidden()}</HandState>
      ) : hasGame ? (
        <SortableContext
          id={HAND_DROP_ID}
          items={sortableIds}
          strategy={horizontalListSortingStrategy}
        >
          <GameBoardDraftDropZone
            id={HAND_DROP_ID}
            className="min-h-0 rounded-3xl border border-transparent"
          >
            {availableHandEntries.length ? (
              <div className="min-h-0 scroll-fade-x touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain px-(--card-spacing) pb-2">
                <div data-onboarding-target="hand-cards" className="mx-auto flex w-max gap-2">
                  {availableHandEntries.map((entry) => (
                    <SortableCard
                      key={entry.key}
                      card={entry.card}
                      size="hand"
                      id={entry.key}
                      className={entry.key === revealedHandKey ? "invisible" : undefined}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <HandState>
                {hasDraftedCompositions ? m.all_cards_staged() : m.no_cards_in_hand()}
              </HandState>
            )}
          </GameBoardDraftDropZone>
        </SortableContext>
      ) : (
        <HandState loading>{m.waiting_game_snapshot()}</HandState>
      )}
    </Card>
  );
}
