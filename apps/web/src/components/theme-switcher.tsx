import ComputerIcon from "@hugeicons/core-free-icons/ComputerIcon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import PaletteIcon from "@hugeicons/core-free-icons/PaletteIcon";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { boardTheme, colorScheme } from "#/lib/preferences";
import { m } from "#/paraglide/messages.js";

const themeNames = {
  tide: "High Tide",
  regatta: "Carnival Quay",
  solstice: "Solstice",
  coral: "Bell Reef",
  ghostlight: "Wrecklight",
};

const colorSchemes = [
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
  const { value: theme } = usePreference(boardTheme);
  const { value: scheme } = usePreference(colorScheme);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="raised"
            size="icon"
            className={className}
            aria-label={m.theme()}
          />
        }
      >
        <HugeiconsIcon icon={PaletteIcon} strokeWidth={2} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{m.theme()}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => boardTheme.set(value as typeof theme)}
          >
            {boardTheme.values.map((value) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <img
                  src={value === "tide" ? "/tide/pilferer.webp" : `/themes/${value}/joker.webp`}
                  alt=""
                  className="size-8 shrink-0 rounded-lg bg-paper object-contain p-0.5 ring-1 ring-ink/15"
                />
                {themeNames[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{m.color_scheme()}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={scheme}
            onValueChange={(value) => colorScheme.set(value as typeof scheme)}
          >
            {colorSchemes.map((option) => (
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
