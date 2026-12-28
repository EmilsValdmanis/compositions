"use client";

import * as React from "react";
import {
  PopoverContent as PopoverContentPrimitive,
  PopoverDescription as PopoverDescriptionPrimitive,
  Popover as PopoverPrimitive,
  PopoverTitle as PopoverTitlePrimitive,
  PopoverTrigger as PopoverTriggerPrimitive,
} from "@ui-sdk/react/popover";
import { cn } from "cn";

function Popover({ ...props }: React.ComponentProps<typeof PopoverPrimitive>) {
  return <PopoverPrimitive {...props} />;
}

function PopoverTrigger({ ...props }: React.ComponentProps<typeof PopoverTriggerPrimitive>) {
  return <PopoverTriggerPrimitive {...props} />;
}

function PopoverContent({
  className,
  animation = "zoom",
  size,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverContentPrimitive> & {
  animation?: "zoom" | "fade";
  size?: "adaptive" | "sm" | "picker";
}) {
  return (
    <PopoverContentPrimitive
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className={cn(
        "flex max-h-(--available-height) w-72 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-auto overscroll-contain gap-4 rounded-3xl bg-popover p-4 text-sm text-popover-foreground shadow-popup outline-hidden duration-100 data-starting-style:opacity-0",
        size === "sm" && "p-2",
        size === "adaptive" && "max-xs:p-2.5",
        size === "picker" &&
          "w-75.5 gap-2.5 rounded-2xl p-2.5 pt-4 *:shrink-0 short-landscape:gap-1.5 short-landscape:py-2",
        animation === "fade"
          ? "transition-opacity data-ending-style:opacity-0"
          : "data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards data-closed:zoom-out-95",
        className,
      )}
      {...props}
    />
  );
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-1 text-sm", className)}
      {...props}
    />
  );
}

function PopoverTitle({
  className,
  variant,
  ...props
}: React.ComponentProps<typeof PopoverTitlePrimitive> & { variant?: "strong" | "section" }) {
  return (
    <PopoverTitlePrimitive
      className={cn(
        "text-base",
        !variant && "font-semibold",
        variant === "strong" && "font-extrabold text-brand",
        variant === "section" && "mx-2 leading-5 font-heavy tracking-tight",
        className,
      )}
      {...props}
    />
  );
}

function PopoverDescription({
  className,
  ...props
}: React.ComponentProps<typeof PopoverDescriptionPrimitive>) {
  return (
    <PopoverDescriptionPrimitive className={cn("text-muted-foreground", className)} {...props} />
  );
}

export { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger };
