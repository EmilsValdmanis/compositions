import type * as React from "react";
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const outlineBadge =
  "border-border bg-card text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground";

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-3xl border border-transparent px-2 py-0.5 text-xs font-bold whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        tier: [
          "bg-secondary text-secondary-foreground in-aria-[current=true]:bg-card in-[tfoot]:bg-card",
          "@max-stats:h-auto @max-stats:max-w-[28cqw] @max-stats:px-[0.4rem] @max-stats:py-[0.2rem]",
          "@max-stats:text-[0.6875rem]/label @max-stats:wrap-anywhere @max-stats:whitespace-normal",
        ],
        counter: "min-w-5 bg-action px-1 py-0 text-action-foreground ring-2 ring-card",
        host: "bg-secondary text-secondary-foreground max-tablet:bg-transparent max-tablet:p-0",
        hand: "h-auto flex-row-reverse gap-[0.2em] border-0 bg-transparent p-0 [font:inherit] text-inherit data-last-card:text-last-card",
        plain: "border-0 bg-transparent px-1.5 py-0 font-extrabold text-inherit",
        victory: "bg-victory text-victory-foreground",
        rank: [
          "h-7 min-w-8 border-0 bg-muted text-sm text-muted-foreground",
          "data-[rank=1]:bg-gold data-[rank=1]:text-gold-foreground",
          "data-[rank=2]:bg-silver data-[rank=2]:text-silver-foreground",
          "data-[rank=3]:bg-bronze data-[rank=3]:text-bronze-foreground",
        ],
        destructive: "bg-destructive text-background focus-visible:ring-destructive/20",
        outline: outlineBadge,
        draft: [
          outlineBadge,
          "h-6",
          "in-data-[opening-state=ready]:border-draft-ready-border in-data-[opening-state=ready]:bg-draft-ready in-data-[opening-state=ready]:text-draft-ready-foreground",
          "in-data-[opening-state=short]:border-draft-short-border in-data-[opening-state=short]:bg-draft-short in-data-[opening-state=short]:text-draft-short-foreground",
        ],
        ghost: "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: React.ComponentProps<"span"> & { render?: RenderProp } & VariantProps<typeof badgeVariants>) {
  return renderElement(
    "span",
    mergeProps(
      { "data-slot": "badge", "data-variant": variant },
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
  );
}

export { Badge, badgeVariants };
