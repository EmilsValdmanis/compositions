import * as React from "react";
import { Button as ButtonPrimitive } from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const portraitButton = "size-auto p-0";
const smallButton = "h-8.5 gap-1.5 px-3";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-bold whitespace-nowrap transition-[translate,background-color,color,box-shadow] duration-150 ease-out outline-none select-none motion-reduce:transition-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card enabled:active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-55 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-action text-action-foreground shadow-action enabled:hover:bg-action/90 enabled:active:shadow-none",
        raised: [
          "bg-card text-brand shadow-tide",
          "in-data-[slot=app-header]:h-(--tool-size) in-data-[slot=app-header]:data-[size=icon]:w-(--tool-size)",
          "enabled:hover:bg-secondary aria-expanded:bg-accent enabled:active:shadow-none",
        ],
        outline: "border-border bg-card text-brand hover:bg-accent aria-expanded:bg-accent",
        secondary: "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost:
          "hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:ring-destructive/35",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-4",
        adaptive: "h-10 gap-2 px-4 @max-[30rem]/page:px-2 @max-[30rem]/page:text-compact",
        xs: "h-7 gap-1 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        compact: [smallButton, "max-tablet:px-2.5 max-tablet:text-compact"],
        multiline: [smallButton, "max-tablet:text-compact/button max-tablet:whitespace-normal"],
        sm: smallButton,
        ready: "h-12 gap-2 px-3.5 text-base/button font-extrabold whitespace-normal",
        lg: "h-12 gap-2 px-6 text-base font-extrabold",
        hero: "h-14 gap-3 px-4 text-base min-[370px]:text-lg sm:px-8 font-extrabold [&_svg:not([class*='size-'])]:size-5",
        portrait: portraitButton,
        // Extend the avatar's hit area over the seat without adding a second focus stop.
        seat: [
          portraitButton,
          "static translate-none! before:absolute before:inset-0 before:z-1 before:rounded-[3rem]",
        ],
        icon: "size-10 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8.5",
        "icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
