import NumberFlow, { type NumberFlowProps } from "@number-flow/react";
import { cn } from "cn";
import { useShouldReduceMotion } from "#/lib/reduced-motion";

const numberTiming: KeyframeAnimationOptions = {
  duration: 220,
  easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  fill: "both",
};

const opacityTiming: KeyframeAnimationOptions = {
  duration: 150,
  easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  fill: "both",
};

type AnimatedNumberProps = Omit<
  NumberFlowProps,
  "transformTiming" | "spinTiming" | "opacityTiming" | "respectMotionPreference"
>;

export function AnimatedNumber({ className, ...props }: AnimatedNumberProps) {
  const shouldReduceMotion = useShouldReduceMotion();

  return (
    <NumberFlow
      className={cn("inline-block align-baseline tabular-nums", className)}
      transformTiming={numberTiming}
      spinTiming={numberTiming}
      opacityTiming={opacityTiming}
      animated={!shouldReduceMotion}
      respectMotionPreference
      isolate
      {...props}
    />
  );
}
