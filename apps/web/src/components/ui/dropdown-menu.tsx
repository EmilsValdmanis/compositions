"use client";

import * as React from "react";
import * as MenuPrimitive from "@ui-sdk/react/menu";
import { cn } from "cn";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";

function DropdownMenu({ ...props }: React.ComponentProps<typeof MenuPrimitive.Menu>) {
  return <MenuPrimitive.Menu {...props} />;
}

function DropdownMenuTrigger({ ...props }: React.ComponentProps<typeof MenuPrimitive.MenuTrigger>) {
  return <MenuPrimitive.MenuTrigger {...props} />;
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuContent>) {
  return (
    <MenuPrimitive.MenuContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className={cn(
        "max-h-(--available-height) w-(--anchor-width) min-w-48 max-w-(--available-width) overflow-x-hidden overflow-y-auto overscroll-contain rounded-3xl p-1.5 text-popover-foreground shadow-popup transition-opacity duration-100 outline-none data-starting-style:opacity-0 data-closed:overflow-hidden data-closed:opacity-0 motion-reduce:transition-none relative bg-popover **:data-highlighted:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuGroup({ ...props }: React.ComponentProps<typeof MenuPrimitive.MenuGroup>) {
  return <MenuPrimitive.MenuGroup {...props} />;
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuGroupLabel> & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.MenuGroupLabel
      data-inset={inset}
      className={cn("px-3 py-2.5 text-xs text-muted-foreground data-inset:pl-9.5", className)}
      {...props}
    />
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuItem> & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <MenuPrimitive.MenuItem
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "group/dropdown-menu-item relative flex cursor-pointer items-center gap-2.5 min-h-10 rounded-xl px-3 py-2 text-sm font-semibold outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSub({ ...props }: React.ComponentProps<typeof MenuPrimitive.MenuSub>) {
  return <MenuPrimitive.MenuSub {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuSubTrigger>, "children"> & {
  children?: React.ReactNode;
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.MenuSubTrigger
      data-inset={inset}
      className={cn(
        "flex cursor-pointer items-center gap-2 min-h-10 rounded-xl px-3 py-2 text-sm font-semibold outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-open:bg-accent data-open:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="ml-auto" />
    </MenuPrimitive.MenuSubTrigger>
  );
}

function DropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "end",
  sideOffset = 0,
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSubContent>) {
  return (
    <MenuPrimitive.MenuSubContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className={cn(
        "max-h-(--available-height) w-auto min-w-36 max-w-(--available-width) overflow-x-hidden overflow-y-auto overscroll-contain rounded-3xl p-1.5 text-popover-foreground shadow-popup transition-opacity duration-100 outline-none data-starting-style:opacity-0 data-closed:overflow-hidden data-closed:opacity-0 motion-reduce:transition-none relative bg-popover **:data-highlighted:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  value,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuCheckboxItem>, "children" | "value"> & {
  children?: React.ReactNode;
  inset?: boolean;
  value?: string;
}) {
  const id = React.useId();

  return (
    <MenuPrimitive.MenuCheckboxItem
      value={value ?? id}
      data-inset={inset}
      className={cn(
        "relative flex cursor-pointer items-center gap-2.5 min-h-10 rounded-xl py-2 pr-13 pl-3 text-sm font-semibold outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-9.5 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      checked={checked}
      {...props}
    >
      <span aria-hidden="true" className="option-switch">
        <span />
      </span>
      {children}
    </MenuPrimitive.MenuCheckboxItem>
  );
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuRadioGroup>) {
  return <MenuPrimitive.MenuRadioGroup {...props} />;
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: Omit<React.ComponentProps<typeof MenuPrimitive.MenuRadioItem>, "children"> & {
  children?: React.ReactNode;
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.MenuRadioItem
      closeOnSelect
      data-inset={inset}
      className={cn(
        "relative flex cursor-pointer items-center gap-2.5 min-h-10 rounded-xl py-2 pr-8 pl-3 text-sm font-semibold outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-9.5 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <span className="pointer-events-none absolute right-2 flex items-center justify-center">
        <MenuPrimitive.MenuItemIndicator>
          <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} />
        </MenuPrimitive.MenuItemIndicator>
      </span>
      {children}
    </MenuPrimitive.MenuRadioItem>
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSeparator>) {
  return (
    <MenuPrimitive.MenuSeparator
      className={cn("-mx-1.5 my-1.5 h-px bg-border/50", className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
