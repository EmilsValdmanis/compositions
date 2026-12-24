import { GameOnboardingContext } from "#/components/game-contexts";
import { Coast } from "#/components/coast";
import { lazy, startTransition, Suspense, useContext, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "#/components/ui/toast";
import { Spinner } from "#/components/ui/spinner";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages.js";

const TutorialGame = lazy(() => import("./game-onboarding"));

export function useGameOnboarding() {
  const context = useContext(GameOnboardingContext);
  if (!context) {
    throw new Error("useGameOnboarding must be used within GameOnboardingProvider");
  }
  return context;
}

export function GameOnboardingProvider({
  children,
  completedVersion,
  requiredVersion,
  isGuest = false,
}: {
  isGuest?: boolean;
  children: ReactNode;
  completedVersion: number | null;
  requiredVersion: number | null;
}) {
  const [completedInSession, setCompletedInSession] = useState(false);
  const [replayRequested, setReplayRequested] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const mustComplete =
    completedVersion !== null &&
    requiredVersion !== null &&
    completedVersion < requiredVersion &&
    !completedInSession;
  const open = mustComplete || replayRequested;

  function startTutorial() {
    setIsCompleting(false);
    startTransition(() => setReplayRequested(true));
  }

  async function completeTutorial() {
    if (!mustComplete) {
      setReplayRequested(false);
      return;
    }
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      await authClient.completeOnboarding();
      setCompletedInSession(true);
      setReplayRequested(false);
      setIsCompleting(false);
    } catch {
      setIsCompleting(false);
      toast.error(m.onboarding_completion_error());
    }
  }

  return (
    <GameOnboardingContext.Provider value={{ startTutorial }}>
      <div className="contents" inert={open || undefined} aria-hidden={open || undefined}>
        {children}
      </div>
      <Suspense
        fallback={
          <div className="fixed inset-0 z-40 isolate grid place-items-center">
            <Coast />
            <span className="grid size-16 place-items-center rounded-full bg-card text-brand shadow-tide">
              <Spinner aria-label={m.onboarding_practice_game()} />
            </span>
          </div>
        }
      >
        <AnimatePresence>
          {open ? (
            <TutorialGame
              isCompleting={isCompleting}
              onComplete={completeTutorial}
              allowSkip={isGuest && mustComplete}
            />
          ) : null}
        </AnimatePresence>
      </Suspense>
    </GameOnboardingContext.Provider>
  );
}
