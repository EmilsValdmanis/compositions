import type { HandEntry } from "#/game/cards/card";
import type { CompositionSnapshot } from "@compositions/protocol";
import { planTableDraft, type TableDraftPlan } from "./table-draft";
import type { DraftComposition } from "./edit";

export type DraftedCompositionView = DraftComposition & {
  entries: HandEntry[];
};

export type TableCompositionView = {
  tableIndex: number;
  key: string;
  snapshot: CompositionSnapshot;
  draft?: TableDraftPlan;
};

function mapHandKeysToEntries(handKeys: string[], entryByKey: Map<string, HandEntry>) {
  return handKeys.flatMap((key) => entryByKey.get(key) ?? []);
}

function pruneDraftCompositions(compositions: DraftComposition[], entries: Map<string, HandEntry>) {
  return compositions.flatMap((draft) => {
    const handKeys = draft.handKeys.filter((key) => entries.has(key));
    return handKeys.length ? { ...draft, handKeys } : [];
  });
}

function buildTableCompositionViews(
  activeCompositions: CompositionSnapshot[],
  draftCompositions: DraftComposition[],
  entryByKey: Map<string, HandEntry>,
) {
  const views: TableCompositionView[] = activeCompositions.map((composition, index) => ({
    tableIndex: index,
    key: `table-${index}`,
    snapshot: composition,
  }));

  for (const composition of draftCompositions) {
    if (composition.tableIndex === null) {
      continue;
    }

    const existing = views[composition.tableIndex];
    if (existing) {
      const entries = mapHandKeysToEntries(composition.handKeys, entryByKey);
      if (entries.length > 0) {
        existing.draft = planTableDraft(existing.snapshot, { ...composition, entries });
      }
    }
  }

  return views;
}

export function resolveDraftViews(
  activeCompositions: CompositionSnapshot[],
  scopedDraftCompositions: DraftComposition[],
  handEntries: HandEntry[],
) {
  const allEntryByKey = new Map(handEntries.map((entry) => [entry.key, entry]));
  let draftCompositions = pruneDraftCompositions(scopedDraftCompositions, allEntryByKey);
  let tableCompositions = buildTableCompositionViews(
    activeCompositions,
    draftCompositions,
    allEntryByKey,
  );
  const virtualReclaimedJokers = buildVirtualReclaimedJokers(tableCompositions);

  // Only a reclaim can introduce new keys that need a second pass.
  if (virtualReclaimedJokers.length > 0) {
    for (const entry of virtualReclaimedJokers) allEntryByKey.set(entry.key, entry);
    draftCompositions = pruneDraftCompositions(scopedDraftCompositions, allEntryByKey);
    tableCompositions = buildTableCompositionViews(
      activeCompositions,
      draftCompositions,
      allEntryByKey,
    );
  }

  const draftedCompositionsView: DraftedCompositionView[] = draftCompositions.map(
    (composition) => ({
      ...composition,
      entries: mapHandKeysToEntries(composition.handKeys, allEntryByKey),
    }),
  );

  return {
    draftedCompositionsView,
    tableCompositions,
    virtualReclaimedJokers,
    draftCompositions,
    allEntryByKey,
  };
}

function buildVirtualReclaimedJokers(tableCompositions: TableCompositionView[]) {
  const virtualJokers: HandEntry[] = [];

  for (const composition of tableCompositions) {
    for (const reclaim of composition.draft?.reclaims ?? []) {
      virtualJokers.push({
        key: `reclaimed-joker-${composition.tableIndex}-${reclaim.jokerIndex}`,
        card: { isJoker: true },
        sourceIndex: -1,
        isVirtual: true,
      });
    }
  }

  return virtualJokers;
}
