import * as React from "react";
import {
  SliderControl,
  SliderIndicator,
  Slider as SliderRoot,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import { cn } from "cn";

function Slider({
  className,
  thumbAriaLabelledBy,
  defaultValue,
  value,
  min = 0,
  max = 100,
  ...props
}: React.ComponentProps<typeof SliderRoot> & { thumbAriaLabelledBy?: string }) {
  const currentValue = value ?? defaultValue;
  const thumbCount = Array.isArray(currentValue) ? currentValue.length : 1;

  return (
    <SliderRoot
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      {...props}
    >
      <SliderControl className="relative flex min-h-9 w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderTrack className="relative grow overflow-hidden rounded-full bg-input select-none data-horizontal:h-2 data-horizontal:w-full data-vertical:h-full data-vertical:w-2">
          <SliderIndicator className="rounded-full bg-primary select-none data-horizontal:h-full data-vertical:w-full" />
        </SliderTrack>
        {Array.from({ length: thumbCount }, (_, index) => (
          <SliderThumb
            aria-labelledby={thumbAriaLabelledBy}
            key={index}
            index={index}
            className="block size-6 shrink-0 cursor-grab rounded-full border-3 border-card bg-action shadow-tide active:cursor-grabbing transition-[color,box-shadow,background-color] select-none not-dark:bg-clip-padding hover:ring-4 hover:ring-ring/30 has-focus-visible:ring-4 has-focus-visible:ring-ring/30 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderControl>
    </SliderRoot>
  );
}

export { Slider };
