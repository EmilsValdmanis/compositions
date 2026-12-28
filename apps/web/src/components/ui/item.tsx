import * as React from "react";
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

import { Separator } from "#/components/ui/separator";

function ItemGroup({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & { variant?: "details" | "tiles" | "seats" }) {
  return (
    <div
      role="list"
      data-slot="item-group"
      className={cn(
        "group/item-group w-full",
        variant === "seats"
          ? [
              "mx-auto grid grid-flow-col justify-center gap-[clamp(0.375rem,1.2cqw,1.25rem)]",
              "@max-[21rem]/board:has-[>:nth-child(4)]:gap-1",
            ]
          : "flex flex-col gap-4 has-data-[size=sm]:gap-2.5 has-data-[size=xs]:gap-2",
        variant === "tiles" &&
          "-mt-1.5 pt-1.5 max-tablet:grid-cols-2 max-tablet:gap-2 short-landscape:grid-cols-1 short-landscape:has-data-[size=xs]:gap-1.5",
        variant === "details" && "max-sm:*:rounded-chip max-sm:*:py-2.5",
        className,
      )}
      {...props}
    />
  );
}

function ItemSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      className={cn("my-2", className)}
      {...props}
    />
  );
}

const itemVariants = cva(
  "group/item flex w-full flex-wrap items-center rounded-2xl border text-sm transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [a]:transition-colors [a]:hover:bg-muted",
  {
    variants: {
      size: {
        default: "gap-3.5 px-4 py-3.5",
        row: "min-h-11 gap-3 px-3.5 py-2 group-has-[>:nth-child(5)]/order:min-h-10 group-has-[>:nth-child(5)]/order:py-1",
        sm: "gap-3.5 px-3.5 py-3",
        xs: "gap-2.5 px-3 py-2.5 in-data-[slot=dropdown-menu-content]:p-0 in-data-[slot=menu-content]:p-0",
      },
      variant: {
        default: "border-transparent",
        outline: "border-border",
        step: "border-0 bg-secondary font-extrabold text-brand @max-guide:px-1 @max-guide:text-compact @max-guide:wrap-anywhere",
        banner: [
          "relative overflow-hidden border-0 bg-primary text-primary-foreground",
          "before:pointer-events-none before:absolute before:right-0 before:bottom-0 before:h-full before:w-[55%]",
          "before:bg-current before:opacity-22 before:[mask:url(/tide/foam.svg)_right_bottom/100%_auto_no-repeat]",
          "@max-guide:gap-2 @max-guide:p-3 @max-guide:[&_button]:px-2.5",
          "@max-xs:[&_button]:text-small @max-xs:[&_svg[data-icon=inline-end]]:hidden",
          "compact-lobby:px-3 compact-lobby:py-2",
        ],
        seat: [
          "grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_auto] gap-x-[0.6rem] gap-y-0 rounded-full border-0 bg-card py-tag pr-[0.8rem] pl-2 text-brand shadow-tide",
          "has-[button:hover]:bg-accent has-[button[aria-expanded=true]]:bg-accent",
          "@max-[45rem]/board:gap-x-1.5 @max-[45rem]/board:px-[0.6rem] @max-[34rem]/board:gap-x-[0.3rem] @max-[34rem]/board:px-2 board-landscape:py-1",
          "stacked-seat:grid-cols-[auto_minmax(0,max-content)] stacked-seat:justify-center stacked-seat:gap-x-1 stacked-seat:gap-y-[0.22rem]",
          "stacked-seat:rounded-[1.125rem] stacked-seat:px-[clamp(0.375rem,2cqw,0.625rem)] stacked-seat:pb-1.5",
          "stacked-seat:@max-[21rem]/board:gap-0.75 stacked-seat:@max-[21rem]/board:px-1.5",
        ],
        tile: "border-0 bg-muted max-tablet:gap-[0.45rem] max-tablet:px-[0.6rem] max-tablet:py-[0.55rem] max-2xs:gap-[0.3rem] max-2xs:p-2 short-landscape:py-1.5",
        accent: "border-transparent bg-muted text-brand",
        muted: "border-transparent bg-muted",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Item({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: React.ComponentProps<"div"> & { render?: RenderProp } & VariantProps<typeof itemVariants>) {
  return renderElement(
    "div",
    mergeProps(
      { "data-slot": "item", "data-variant": variant, "data-size": size },
      {
        className: cn(itemVariants({ variant, size, className })),
      },
      props,
    ),
    render,
  );
}

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 group-has-data-[slot=item-description]/item:translate-y-0.5 group-has-data-[slot=item-description]/item:self-start [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "[&_svg:not([class*='size-'])]:size-4",
        image:
          "size-10 overflow-hidden rounded-xl group-data-[size=sm]/item:size-8 group-data-[size=xs]/item:size-6 group-data-[size=xs]/item:rounded-lg [&_img]:size-full [&_img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function ItemMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant, className }))}
      {...props}
    />
  );
}

function ItemContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-content"
      className={cn(
        "flex flex-1 flex-col gap-1 group-data-[size=xs]/item:gap-0.5 [&+[data-slot=item-content]]:flex-none",
        className,
      )}
      {...props}
    />
  );
}

function ItemTitle({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "tile" | "seat" }) {
  return (
    <div
      data-slot="item-title"
      className={cn(
        "line-clamp-1 flex w-fit items-center gap-2 underline-offset-4",
        variant === "default" &&
          "text-sm leading-snug font-semibold group-data-[variant=accent]/item:font-heavy",
        variant === "seat" && [
          "text-[clamp(0.875rem,1.45cqw,1rem)]/tight font-extrabold",
          "@max-[45rem]/board:text-compact/tight @max-[34rem]/board:text-xs/tight board-landscape:text-xs/tight",
          "stacked-seat:@max-[21rem]/board:text-[0.6875rem]/tight",
        ],
        variant === "tile" && [
          "text-base/snug font-heavy max-tablet:text-sm/snug max-2xs:text-small/snug",
          "@max-[26rem]:has-data-guest:grid @max-[26rem]:has-data-guest:grid-cols-1 @max-[26rem]:has-data-guest:gap-0 @max-[26rem]:has-data-guest:leading-heading",
        ],
        className,
      )}
      {...props}
    />
  );
}

function ItemDescription({
  className,
  expanded,
  ...props
}: React.ComponentProps<"p"> & { expanded?: boolean }) {
  return (
    <p
      data-slot="item-description"
      className={cn(
        "line-clamp-2 text-left text-sm font-normal text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        "group-data-[variant=banner]/item:text-(length:--text-compact)/none group-data-[variant=banner]/item:font-strong group-data-[variant=banner]/item:text-inherit",
        expanded && "line-clamp-none block overflow-visible leading-[1.4]",
        className,
      )}
      {...props}
    />
  );
}

function ItemActions({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & { variant?: "caption" }) {
  return (
    <div
      data-slot="item-actions"
      className={cn(
        "flex items-center gap-2",
        variant === "caption" && [
          "min-w-0 justify-start gap-[0.45em] text-small/label font-strong",
          "@max-[45rem]/board:text-[0.735rem]/label @max-[34rem]/board:gap-[0.22em] @max-[34rem]/board:text-2xs/label board-landscape:text-2xs/label",
          "stacked-seat:col-span-full stacked-seat:justify-center stacked-seat:gap-[0.4em] stacked-seat:@max-[21rem]/board:gap-[0.275em]",
          "@max-[29rem]/board:[&>svg]:size-[0.85rem]",
        ],
        className,
      )}
      {...props}
    />
  );
}

function ItemHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-header"
      className={cn("flex basis-full items-center justify-between gap-2", className)}
      {...props}
    />
  );
}

function ItemFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-footer"
      className={cn("flex basis-full items-center justify-between gap-2", className)}
      {...props}
    />
  );
}

export {
  Item,
  ItemMedia,
  ItemContent,
  ItemActions,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
  ItemDescription,
  ItemHeader,
  ItemFooter,
};
