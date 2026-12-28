import { Coast } from "#/components/coast";
import { SeatPortrait } from "#/game/players/seat-portrait";
import { SpecialWinCards, type WinningHand } from "./special-win";
import { motion } from "motion/react";
import type { PlayerSnapshot } from "@compositions/protocol";
import { Avatar } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import { Caption, P } from "#/components/typography";
import { useShouldReduceMotion } from "#/lib/reduced-motion";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export function WinnerCrown({ large = false }: { large?: boolean }) {
  const shouldReduceMotion = useShouldReduceMotion();

  return (
    <motion.span
      aria-hidden="true"
      className={cn(
        "absolute z-20 origin-bottom-left",
        large ? "-top-8 right-1 w-16" : "-top-2.5 -right-0.5 w-4",
      )}
      initial={
        shouldReduceMotion ? false : { opacity: 0, y: -16, rotate: large ? -12 : 2, scale: 0.5 }
      }
      animate={{ opacity: 1, y: 0, rotate: large ? 8 : 18, scale: 1 }}
      transition={{
        delay: shouldReduceMotion ? 0 : large ? 0.45 : 0.16,
        type: "spring",
        stiffness: 420,
        damping: 17,
      }}
    >
      <img src="/tide/crown.svg" alt="" width="32" height="24" className="w-full" />
    </motion.span>
  );
}

export function GameWinnerTakeover({
  winner,
  special,
  isGameOver,
  onComplete,
}: {
  winner: PlayerSnapshot;
  special: WinningHand | null;
  isGameOver: boolean;
  onComplete: () => void;
}) {
  const shouldReduceMotion = useShouldReduceMotion();
  const announcement = isGameOver
    ? m.wins_game({ name: winner.name })
    : m.won_round({ name: winner.name });

  return (
    <motion.div
      data-slot="game-winner-takeover"
      className="winner-spotlight fixed inset-0 z-100 isolate grid place-items-center overflow-y-auto bg-ocean p-6 text-center"
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0.15 : 0.38 }}
      role="status"
      aria-live="assertive"
      aria-label={special ? announcement + " · " + special.title : announcement}
    >
      <Coast />
      <motion.div
        className={cn(
          "champion relative z-10 flex max-w-[min(100%,56rem)] min-w-0 flex-col items-center text-on-scene [@media(height<=32rem)]:gap-4 [@media(height<=32rem)]:*:my-0",
          special && "pt-8",
        )}
        initial={{ y: shouldReduceMotion ? 0 : 28, scale: shouldReduceMotion ? 1 : 0.82 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ delay: 0.12, type: "spring", stiffness: 240, damping: 20 }}
      >
        {!special && (
          <Caption className="mb-10 rounded-full bg-card px-5 py-2 font-extrabold tracking-winner text-brand uppercase shadow-tide">
            {m.match_champion()}
          </Caption>
        )}
        <div className="relative mb-7">
          <Avatar
            variant="raised"
            className={cn(
              special ? "size-24 md:size-28" : "size-28 md:size-36",
              "[@media(height<=32rem)]:size-18",
            )}
          >
            <SeatPortrait player={winner} />
          </Avatar>
          <WinnerCrown large />
        </div>
        {special ? <SpecialWinCards hand={special} /> : null}
        <motion.h1
          className="max-w-full font-heading text-4xl/none font-extrabold tracking-tight text-balance wrap-anywhere md:text-7xl/none [@media(height<=32rem)]:text-champion/none"
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: shouldReduceMotion ? 0 : 0.42, duration: 0.45 }}
        >
          {special?.title ?? winner.name}
        </motion.h1>
        <P className="mt-4 max-w-full font-bold wrap-anywhere">{announcement}</P>
        <Button type="button" size="hero" className="pointer-events-auto mt-9" onClick={onComplete}>
          {isGameOver ? m.final_scores() : m.round_results()}
        </Button>
      </motion.div>
    </motion.div>
  );
}
