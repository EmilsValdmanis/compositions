import * as React from "react";

import { cn } from "cn";
import { cva, type VariantProps } from "class-variance-authority";

const cardVariants = cva(
  [
    "group/card flex flex-col [--card-spacing:clamp(1rem,3vw,1.5rem)] gap-(--card-spacing)",
    "overflow-hidden rounded-3xl bg-card py-(--card-spacing) text-sm text-card-foreground",
    "has-[>img:first-child]:pt-0 *:[img:first-child]:rounded-t-3xl *:[img:last-child]:rounded-b-3xl",
  ],
  {
    variants: {
      variant: {
        default: "shadow-panel",
        raised: "gap-[0.85rem] shadow-[0_2px_var(--border)]",
        secondary: "rounded-panel-sm bg-secondary",
        outline: "rounded-panel border",
        inset: "rounded-panel-sm inset-ring inset-ring-border",
        flat: "gap-2.5 rounded-none [--card-spacing:0px]",
      },
      size: {
        default: "",
        sm: "[--card-spacing:--spacing(4)]",
        tight: "gap-2",
        table: "pt-3 pb-2",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Card({
  className,
  size = "default",
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return (
    <div
      data-slot="card"
      data-size={size}
      data-variant={variant}
      className={cn(cardVariants({ size, variant }), className)}
      {...props}
    />
  );
}

function CardHeader({
  className,
  density,
  ...props
}: React.ComponentProps<"div"> & { density?: "compact" | "relaxed" }) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1.5 rounded-t-3xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        density === "compact" && "gap-1",
        density === "relaxed" && "gap-3",
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & { variant?: "label" }) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-heading text-lg font-extrabold tracking-tight text-brand",
        variant === "label" &&
          "text-sm/(--text-lg--line-height) font-bold tracking-normal text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CardDescription({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & { variant?: "headline" }) {
  return (
    <div
      data-slot="card-description"
      className={cn(
        "text-sm/5 text-muted-foreground",
        variant === "headline" &&
          "text-[clamp(1.1rem,3vw,1.65rem)]/label font-[850] text-brand compact-height:text-base/heading",
        className,
      )}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="card-content" className={cn("px-(--card-spacing)", className)} {...props} />
  );
}

function CardFooter({
  className,
  layout,
  ...props
}: React.ComponentProps<"div"> & { layout?: "wrap" | "spread" }) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-3xl px-(--card-spacing) [.border-t]:pt-(--card-spacing)",
        layout === "spread" &&
          "flex-wrap gap-3 @max-lg:justify-center @max-lg:[&>button]:w-full [@media(height<43rem)]:gap-2.5",
        layout === "wrap" &&
          "flex-wrap gap-y-3 max-[25rem]:*:px-3.5 max-[25rem]:*:text-[0.9375rem]",
        className,
      )}
      {...props}
    />
  );
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent };
