import { createFileRoute } from "@tanstack/react-router";
import { ProtectedHome } from "#/game/protected-home";
import { ROOM_CODE_LENGTH } from "#/lib/room-code";
import { pageTitle } from "#/lib/page-title";
import { m } from "#/paraglide/messages.js";
import * as z from "zod";

export const Route = createFileRoute("/_protected/")({
  validateSearch: z.object({
    room: z
      .string()
      .trim()
      .min(1)
      .max(ROOM_CODE_LENGTH)
      .transform((value) => value.toUpperCase())
      .optional(),
  }),
  head: () => ({
    meta: [{ title: pageTitle(m.start()) }],
  }),
  component: ProtectedHome,
});
