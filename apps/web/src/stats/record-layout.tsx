import type { ComponentProps } from "react";
import { ToggleGroup } from "#/components/ui/toggle-group";
import { cn } from "#/lib/utils";

export function RecordPage({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "@container/page mx-auto flex w-full max-w-5xl flex-none flex-col gap-4 pb-2.5",
        className,
      )}
      {...props}
    />
  );
}

export function RecordHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "relative isolate flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-card px-6 py-4 text-brand shadow-panel",
        "@max-stats:flex-col @max-stats:gap-3 @max-stats:px-4",
        "after:pointer-events-none after:absolute after:inset-0 after:-z-1 after:rounded-3xl",
        "after:bg-primary after:opacity-9 after:[mask:url(/tide/foam.svg)_repeat-x_bottom/auto_min(3.75rem,70%)]",
        className,
      )}
      {...props}
    />
  );
}

export function RecordFilter({ className, ...props }: ComponentProps<typeof ToggleGroup>) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={0}
      deselectable={false}
      layout="responsive"
      className={cn("shrink-0", className)}
      {...props}
    />
  );
}
