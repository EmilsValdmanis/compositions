import ComputerIcon from "@hugeicons/core-free-icons/ComputerIcon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import PaletteIcon from "@hugeicons/core-free-icons/PaletteIcon";
import Sun03Icon from "@hugeicons/core-free-icons/Sun03Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { usePreference } from "@ui-sdk/react/preferences";
import { selectBoardTheme } from "#/components/coast";
import { Button } from "#/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "#/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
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
  const { value: scheme, resolved } = usePreference(colorScheme);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="raised"
            size="icon"
            className={className}
            aria-label={m.appearance()}
          />
        }
      >
        <HugeiconsIcon icon={PaletteIcon} strokeWidth={2} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align={align} sideOffset={8} size="picker">
        <PopoverTitle variant="section">{m.appearance()}</PopoverTitle>
        <ToggleGroup
          aria-label={m.color_scheme()}
          layout="segmented"
          className="mx-1 mb-1.25 max-xs:mb-0 short-landscape:mb-0"
          spacing={0.75}
          deselectable={false}
          value={[scheme]}
          onValueChange={([value]) => value && colorScheme.set(value)}
        >
          {colorSchemes.map((option) => (
            <ToggleGroupItem key={option.value} value={option.value}>
              <HugeiconsIcon icon={option.icon} aria-hidden="true" />
              {option.label()}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <h3 className="mx-2 text-base/5 font-heavy tracking-tight">{m.board_theme()}</h3>
        <ToggleGroup
          aria-label={m.board_theme()}
          orientation="vertical"
          layout="list"
          spacing={0.5}
          deselectable={false}
          value={[theme]}
          onValueChange={([value]) => value && selectBoardTheme(value)}
        >
          {boardTheme.values.map((value) => {
            const folder = value === "tide" ? "/tide" : `/themes/${value}`;
            return (
              <ToggleGroupItem key={value} value={value}>
                <span className="relative mr-1 h-10.25 w-19.75 shrink-0 max-[18rem]:w-16 short-landscape:h-8 short-landscape:w-16">
                  <img
                    src={`${folder}/preview-${resolved === "dark" ? "night" : "day"}.webp`}
                    alt=""
                    className="size-full rounded-md object-cover shadow-xs"
                  />
                  <img
                    src={`${folder}/preview-joker.webp`}
                    alt=""
                    className="absolute -right-2.25 -bottom-0.25 size-9 object-contain drop-shadow-sm short-landscape:size-7.5"
                  />
                </span>
                {themeNames[value]}
                {value === theme && (
                  <span className="ml-auto grid size-5.25 shrink-0 place-items-center rounded-circle bg-primary text-primary-foreground">
                    <HugeiconsIcon icon={Tick02Icon} strokeWidth={2.4} aria-hidden="true" />
                  </span>
                )}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </PopoverContent>
    </Popover>
  );
}
