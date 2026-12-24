import ComputerIcon from "@hugeicons/core-free-icons/ComputerIcon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import Sun03Icon from "@hugeicons/core-free-icons/Sun03Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { usePreference } from "@ui-sdk/react/preferences";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { colorScheme } from "#/lib/preferences";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

const themeOptions = [
  { value: "light", label: m.theme_light, icon: Sun03Icon },
  { value: "dark", label: m.theme_dark, icon: Moon02Icon },
  { value: "system", label: m.theme_system, icon: ComputerIcon },
] as const;

export function ThemeSwitcher({
  className,
  align = "end",
}: {
  className?: string;
  align?: "start" | "center" | "end";
}) {
  const { value: theme } = usePreference(colorScheme);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="raised"
            size="icon"
            className={cn("relative", className)}
            aria-label={m.theme()}
          />
        }
      >
        <HugeiconsIcon
          icon={Sun03Icon}
          strokeWidth={2}
          data-slot="theme-light-icon"
          className="transition duration-700 dark:scale-95 dark:-rotate-90 dark:opacity-0"
        />
        <HugeiconsIcon
          icon={Moon02Icon}
          strokeWidth={2}
          data-slot="theme-dark-icon"
          className="absolute scale-95 rotate-90 opacity-0 transition duration-700 dark:scale-100 dark:rotate-0 dark:opacity-100"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{m.theme()}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => colorScheme.set(value as typeof theme)}
          >
            {themeOptions.map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value}>
                <HugeiconsIcon icon={option.icon} />
                {option.label()}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
