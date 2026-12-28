// @vitest-environment jsdom

import "#/test/popovers";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Preferences } from "@ui-sdk/react/preferences";
import { afterEach, describe, expect, it } from "bun:test";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { boardTheme, colorScheme } from "#/lib/preferences";

afterEach(cleanup);

describe("ThemeSwitcher", () => {
  it("switches decks and lighting independently from the palette button", async () => {
    render(
      <Preferences preferences={[boardTheme, colorScheme]}>
        <ThemeSwitcher className="absolute top-4 left-4" align="start" />
      </Preferences>,
    );

    const trigger = screen.getByRole("button", { name: "Theme" });
    fireEvent.click(trigger);
    expect(
      await screen.findByRole("menuitemradio", { name: "High Tide", checked: true }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Bell Reef" }));

    expect(localStorage.getItem("compositions.board-theme")).toBe("coral");
    expect(document.documentElement.dataset.boardTheme).toBe("coral");
    expect(document.documentElement.dataset.colorScheme).toBe("system");

    fireEvent.click(trigger);
    expect(
      await screen.findByRole("menuitemradio", { name: "Bell Reef", checked: true }),
    ).toBeTruthy();
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Dark" }));

    expect(localStorage.getItem("theme")).toBe("dark");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");
    expect(document.documentElement.dataset.boardTheme).toBe("coral");

    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "High Tide" }));
    expect(document.documentElement.dataset.boardTheme).toBe("tide");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");
  });
});
