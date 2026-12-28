import { z } from "zod";

export const index = z.int().nonnegative();
export const empty = z.object({});
export const drawSource = z.enum(["deck", "discard"]);

// A draft can include a 13-card hand and all four reclaimed jokers.
export const MAX_DRAFT_SIZE = 17;
