import { z } from "zod";

// Guest names are shared with the table. Reject control characters, bidi
// overrides and whitespace-only input before creating a session.
export const guestNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]*$/u);

export const authSessionSchema = z
  .object({
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      image: z.string(),
      isAdmin: z.boolean(),
      isGuest: z.boolean().optional(),
    }),
  })
  .nullable();
export type AuthSession = z.infer<typeof authSessionSchema>;
