import type { HandEntry } from "#/game/cards/card";
import type {
  CompositionSnapshot,
  DraftCompositionSnapshot,
  TablePlayRequest,
} from "@compositions/protocol";
import { cardsWithTableDraft, planTableDraft } from "./table-draft";
import { draftIssue } from "./feedback";
import { compose, isValidDraftComposition } from "@compositions/game";
import type { DraftedCompositionView } from "./views";

type OpeningTablePlayValidation = {
  canSubmit: boolean;
  reason?: "missing-own-composition";
};

export function buildDraftCompositionSnapshot(
  composition: DraftedCompositionView,
): DraftCompositionSnapshot {
  const cardPlacements = composition.entries.map((entry) => ({
    insertIndex: composition.cardInsertIndices?.[entry.key],
    reclaimJokerIndex: composition.reclaimTargets?.[entry.key],
  }));
  const hasCardPlacements = cardPlacements.some(
    (placement) => placement.insertIndex !== undefined || placement.reclaimJokerIndex !== undefined,
  );

  return {
    id: composition.id,
    tableIndex: composition.tableIndex ?? undefined,
    insertIndex: composition.insertIndex,
    cardPlacements: hasCardPlacements ? cardPlacements : undefined,
    cards: composition.entries.map((entry) => entry.card),
  };
}

export function handIndexAfterSubmittedDrafts(
  rawHandEntries: HandEntry[],
  handKey: string,
  draftedCompositions: DraftedCompositionView[],
) {
  const draggedEntry = rawHandEntries.find((entry) => entry.key === handKey);

  if (!draggedEntry || draggedEntry.isVirtual) {
    return null;
  }

  const playedSourceIndices = new Set<number>();
  for (const composition of draftedCompositions) {
    for (const entry of composition.entries) {
      if (!entry.isVirtual) {
        playedSourceIndices.add(entry.sourceIndex);
      }
    }
  }

  if (playedSourceIndices.has(draggedEntry.sourceIndex)) {
    return null;
  }

  let nextIndex = 0;
  for (const entry of rawHandEntries) {
    if (entry.isVirtual) {
      continue;
    }
    if (entry.sourceIndex === draggedEntry.sourceIndex) {
      return nextIndex;
    }
    if (!playedSourceIndices.has(entry.sourceIndex)) {
      nextIndex += 1;
    }
  }

  return null;
}

type DraftValidationResult = {
  message?: string;
  invalidCompositionIds: Set<string>;
  invalidEntryKeys: Set<string>;
};

export function validateDraftedCompositions(
  activeCompositions: CompositionSnapshot[],
  drafts: DraftedCompositionView[],
): DraftValidationResult {
  let message: string | undefined;
  const invalidCompositionIds = new Set<string>();
  const invalidEntryKeys = new Set<string>();

  for (const draft of drafts) {
    if (draft.tableIndex === null) {
      const cards = draft.entries.map((entry) => entry.card);
      if (!compose(cards, undefined, true)) {
        message ??= draftIssue(cards);
        invalidCompositionIds.add(draft.id);
      }
      continue;
    }

    const composition = activeCompositions[draft.tableIndex];
    if (!composition) {
      draft.entries.forEach((entry) => invalidEntryKeys.add(entry.key));
      continue;
    }

    const finalCards = cardsWithTableDraft(composition, planTableDraft(composition, draft));
    if (isValidDraftComposition(finalCards, composition.type)) {
      continue;
    }

    message ??= draftIssue(finalCards, composition.type);
    const individuallyResponsibleEntries = draft.entries.filter((entry) =>
      isValidDraftComposition(
        cardsWithTableDraft(
          composition,
          planTableDraft(composition, {
            ...draft,
            entries: draft.entries.filter((candidate) => candidate.key !== entry.key),
          }),
        ),
        composition.type,
      ),
    );
    const entriesToMark =
      individuallyResponsibleEntries.length > 0 ? individuallyResponsibleEntries : draft.entries;
    entriesToMark.forEach((entry) => invalidEntryKeys.add(entry.key));
  }

  return { invalidCompositionIds, invalidEntryKeys, message };
}

export function buildTablePlayRequest(
  activeCompositions: CompositionSnapshot[],
  draftedCompositionsView: DraftedCompositionView[],
): TablePlayRequest {
  const compositions: TablePlayRequest["compositions"] = [];
  const additions: TablePlayRequest["additions"] = [];
  const reclaims: TablePlayRequest["reclaims"] = [];

  for (const composition of draftedCompositionsView) {
    if (composition.tableIndex === null) {
      compositions.push({
        cards: composition.entries.map((entry) => entry.card),
      });
      continue;
    }

    const plan = planTableDraft(activeCompositions[composition.tableIndex], composition);
    for (const addition of plan.additions) {
      additions.push({
        compositionIndex: composition.tableIndex,
        insertIndex: addition.insertIndex,
        cards: addition.entries.map((entry) => entry.card),
      });
    }

    for (const reclaim of plan.reclaims) {
      reclaims.push({
        compositionIndex: composition.tableIndex,
        jokerIndex: reclaim.jokerIndex,
        replacementCard: reclaim.replacementEntry.card,
      });
    }
  }

  return {
    compositions,
    additions,
    reclaims,
  };
}

export function validateOpeningTablePlay(
  playerHasOpened: boolean,
  draftedCompositionsView: DraftedCompositionView[],
): OpeningTablePlayValidation {
  if (playerHasOpened) {
    return { canSubmit: true };
  }

  const hasOwnComposition = draftedCompositionsView.some(
    (composition) =>
      composition.tableIndex === null &&
      composition.entries.length > 0 &&
      composition.entries.every((entry) => !entry.isVirtual),
  );

  return hasOwnComposition
    ? { canSubmit: true }
    : { canSubmit: false, reason: "missing-own-composition" };
}
