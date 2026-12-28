import { Preferences } from "@ui-sdk/react/preferences";
import { MotionConfig } from "motion/react";
import { useEffect, useSyncExternalStore } from "react";
import { listenForAudioGesture } from "#/game/audio/game-sounds";
import { boardTheme, colorScheme, gameHaptics, gameSounds, reducedMotion } from "#/lib/preferences";
import { shouldReduceMotion, subscribeToReducedMotion } from "#/lib/reduced-motion";

export function AppPreferences({ children }: { children: React.ReactNode }) {
  useEffect(listenForAudioGesture, []);
  const reduce = useSyncExternalStore(subscribeToReducedMotion, shouldReduceMotion, () => false);

  return (
    <Preferences preferences={[boardTheme, colorScheme, reducedMotion, gameSounds, gameHaptics]}>
      <MotionConfig reducedMotion={reduce ? "always" : "never"}>{children}</MotionConfig>
    </Preferences>
  );
}
