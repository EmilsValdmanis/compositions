"use client";

import * as React from "react";
import {
  ToggleGroup as ToggleGroupPrimitive,
  Toggle as TogglePrimitive,
} from "@ui-sdk/react/toggle";
import { type VariantProps } from "class-variance-authority";
import { cn } from "cn";

import { toggleVariants } from "#/components/ui/toggle";

type GroupStyle = VariantProps<typeof toggleVariants> & {
  spacing?: number;
  orientation?: "horizontal" | "vertical";
  layout?: "responsive" | "wrap" | "compact" | "segmented" | "list";
};

const ToggleGroupContext = React.createContext<GroupStyle>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
});

function ToggleGroup<T extends string = string>({
  className,
  variant,
  size,
  spacing = 2,
  layout,
  orientation = "horizontal",
  children,
  ...props
}: Omit<React.ComponentProps<typeof ToggleGroupPrimitive<T>>, "children"> & {
  children?: React.ReactNode;
} & GroupStyle) {
  return (
    <ToggleGroupPrimitive
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      orientation={orientation}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group flex w-fit flex-row items-center gap-[--spacing(var(--gap))] data-[spacing=0]:data-[variant=outline]:rounded-3xl data-vertical:flex-col data-vertical:items-stretch",
        layout === "compact" && "max-[25rem]:*:px-1.5! max-[25rem]:*:text-small",
        layout === "responsive" &&
          "@max-stats:w-full @max-stats:*:flex-1 @max-stats:*:px-[0.4rem]! @max-[25rem]:[&_svg]:hidden",
        layout === "wrap" &&
          "max-xs:*:px-1! max-xs:*:text-xs/button max-xs:*:text-balance max-xs:*:whitespace-normal",
        layout === "segmented" && "w-auto rounded-chip bg-muted p-0.75",
        layout === "list" && "w-full",
        className,
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size, spacing, orientation, layout }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive> & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-3 group-data-[spacing=0]/toggle-group:shadow-none focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-2.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-2.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-3xl group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-3xl group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-3xl group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-3xl group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        context.layout === "segmented" &&
          "min-w-0 flex-1 gap-1.25 rounded-lg px-1 text-(length:--text-small) font-strong text-muted-foreground hover:bg-accent aria-pressed:shadow-xs max-[18rem]:gap-0.75 max-[18rem]:text-xs",
        context.layout === "list" &&
          "h-auto min-h-13.5 justify-start gap-3.5 rounded-chip py-1.5 pr-3 pl-1.75 font-bold tracking-[-0.01em] whitespace-normal aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:hover:bg-accent aria-pressed:hover:text-accent-foreground max-xs:min-h-12.25 max-xs:gap-2.5 max-xs:py-1 short-landscape:min-h-10 short-landscape:py-0.5",
        className,
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
