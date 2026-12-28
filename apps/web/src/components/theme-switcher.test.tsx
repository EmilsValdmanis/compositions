// @vitest-environment jsdom

import "#/test/popovers";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Preferences } from "@ui-sdk/react/preferences";
import { afterEach, expect, it } from "bun:test";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { boardTheme, colorScheme } from "#/lib/preferences";

afterEach(cleanup);

it("previews the selected lighting and lets players compare decks without reopening the panel", async () => {
  render(
    <Preferences preferences={[boardTheme, colorScheme]}>
      <ThemeSwitcher align="start" />
    </Preferences>,
  );

  const trigger = screen.getByRole("button", { name: "Appearance" });
  fireEvent.click(trigger);
  const panel = within(await screen.findByRole("dialog", { name: "Appearance" }));
  const boards = within(panel.getByRole("group", { name: "Board theme" }));
  const light = within(panel.getByRole("group", { name: "Color scheme" }));
  const reef = boards.getByRole("button", { name: "Bell Reef" });

  expect(boards.getByRole("button", { pressed: true }).textContent).toBe("High Tide");
  fireEvent.click(reef);
  expect(localStorage.getItem("compositions.board-theme")).toBe("coral");
  expect(document.documentElement.dataset.boardTheme).toBe("coral");
  expect(document.documentElement.dataset.colorScheme).toBe("system");

  fireEvent.click(light.getByRole("button", { name: "Dark" }));
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(document.documentElement.dataset.colorScheme).toBe("dark");
  expect(boards.getByRole("button", { pressed: true })).toBe(reef);
  expect(reef.querySelector("img")?.getAttribute("src")).toBe("/themes/coral/preview-night.webp");

  fireEvent.click(boards.getByRole("button", { name: "High Tide" }));
  expect(document.documentElement.dataset.boardTheme).toBe("tide");
  expect(document.documentElement.dataset.colorScheme).toBe("dark");
  fireEvent.click(light.getByRole("button", { name: "Light" }));
  expect(reef.querySelector("img")?.getAttribute("src")).toBe("/themes/coral/preview-day.webp");
  fireEvent.keyDown(reef, { key: "Escape" });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});
