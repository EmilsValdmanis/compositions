import { Preferences } from "@ui-sdk/react/preferences";
import { MotionConfig } from "motion/react";
import { useSyncExternalStore } from "react";
import { colorScheme, gameSounds, reducedMotion } from "#/lib/preferences";
import { shouldReduceMotion, subscribeToReducedMotion } from "#/lib/reduced-motion";

export function AppPreferences({ children }: { children: React.ReactNode }) {
  const reduce = useSyncExternalStore(subscribeToReducedMotion, shouldReduceMotion, () => false);

  return (
    <Preferences preferences={[colorScheme, reducedMotion, gameSounds]}>
      <MotionConfig reducedMotion={reduce ? "always" : "never"}>{children}</MotionConfig>
    </Preferences>
  );
}
