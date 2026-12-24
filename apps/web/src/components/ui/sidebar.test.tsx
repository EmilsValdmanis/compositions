// @vitest-environment jsdom
import "#/test/popovers";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "bun:test";
import { SidebarMenuButton, SidebarProvider } from "#/components/ui/sidebar";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function menu(open: boolean) {
  return (
    <SidebarProvider open={open}>
      <SidebarMenuButton tooltip={{ children: "Lobby", hidden: false }}>Home</SidebarMenuButton>
    </SidebarProvider>
  );
}

it("closes a collapsed menu tooltip on expansion without replacing its trigger", async () => {
  const view = render(menu(false));
  const button = view.getByRole("button");
  const openTooltip = () => document.querySelector('[role="tooltip"][data-open]');
  await act(async () => {
    button.dispatchEvent(new window.PointerEvent("pointerenter", { pointerType: "mouse" }));
  });
  expect(openTooltip()?.textContent).toBe("Lobby");

  view.rerender(menu(true));
  expect(openTooltip()).toBeNull();
  expect(view.getByRole("button")).toBe(button);
  view.rerender(menu(false));
  expect(openTooltip()).toBeNull();
});

it("keeps tooltip content out of the mobile drawer even if the desktop sidebar was collapsed", () => {
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new window.EventTarget(), { matches: query === "(width < 48rem)" }),
  );
  const view = render(menu(false));
  expect(view.getByRole("button").textContent).toBe("Home");
  expect(view.queryByText("Lobby")).toBeNull();
});
