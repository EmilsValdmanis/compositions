import {
  createContext,
  lazy,
  startTransition,
  Suspense,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "#/components/ui/toast";
import { Spinner } from "#/components/ui/spinner";
import { authClient } from "#/lib/auth-client";
import { m } from "#/paraglide/messages.js";

const TutorialGame = lazy(() => import("./game-onboarding"));

type GameOnboardingContextValue = {
  startTutorial: () => void;
};

const GameOnboardingContext = createContext<GameOnboardingContextValue | null>(null);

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
}: {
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
          <div className="fixed inset-0 z-40 grid place-items-center bg-background">
            <Spinner aria-label={m.onboarding_practice_game()} />
          </div>
        }
      >
        <AnimatePresence>
          {open ? <TutorialGame isCompleting={isCompleting} onComplete={completeTutorial} /> : null}
        </AnimatePresence>
      </Suspense>
    </GameOnboardingContext.Provider>
  );
}
