// @vitest-environment jsdom

import "#/test/popovers";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Preferences } from "@ui-sdk/react/preferences";
import { afterEach, describe, expect, it } from "bun:test";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { colorScheme } from "#/lib/preferences";

afterEach(cleanup);

describe("ThemeSwitcher", () => {
  it("opens from its icon button and changes the selected theme", async () => {
    render(
      <Preferences preferences={[colorScheme]}>
        <ThemeSwitcher className="absolute top-4 left-4" align="start" />
      </Preferences>,
    );

    const trigger = screen.getByRole("button", { name: "Theme" });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Dark" }));

    expect(localStorage.getItem("theme")).toBe("dark");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");
    expect(colorScheme.get().resolved).toBe("dark");
  });
});
