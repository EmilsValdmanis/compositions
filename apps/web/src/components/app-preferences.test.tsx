// @vitest-environment jsdom
import { dark, motion } from "#/test/media-queries";
import { runInNewContext } from "node:vm";
import { act, cleanup, render, screen } from "@testing-library/react";
import { usePreference } from "@ui-sdk/react/preferences";
import { afterEach, expect, it, vi } from "bun:test";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { boardTheme, colorScheme, gameSounds, reducedMotion } from "#/lib/preferences";

vi.stubGlobal("matchMedia", (query: string) => (query.includes("color-scheme") ? dark : motion));
const { AppPreferences } = await import("#/components/app-preferences");
const { shouldReduceMotion, useShouldReduceMotion } = await import("#/lib/reduced-motion");

function Settings() {
  const scheme = usePreference(colorScheme);
  const reduce = usePreference(reducedMotion);
  const sounds = usePreference(gameSounds);
  return (
    <output>
      {scheme.resolved} {reduce.value} {sounds.value}
    </output>
  );
}

function MotionReader() {
  return <span>{useShouldReduceMotion() ? "reduced" : "full"}</span>;
}

function App() {
  return (
    <AppPreferences>
      <Settings />
      <MotionReader />
      <MotionReader />
    </AppPreferences>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  dark.matches = false;
  motion.matches = false;
  boardTheme.set("tide");
  colorScheme.set("system");
  reducedMotion.set("false");
  gameSounds.set("true");
  localStorage.clear();
  document.documentElement.removeAttribute("data-board-theme");
  document.documentElement.removeAttribute("data-color-scheme");
  document.documentElement.removeAttribute("data-reduce-motion");
});

it("applies existing saved preferences before hydration and restores them without mismatches", async () => {
  localStorage.setItem("compositions.board-theme", "regatta");
  localStorage.setItem("theme", "dark");
  localStorage.setItem("compositions.reduce-motion-enabled", "true");
  localStorage.setItem("compositions.game-sounds-enabled", "false");
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(<App />);
  const script = container.querySelector("script")!;
  runInNewContext(script.textContent, {
    document: { documentElement: document.documentElement, currentScript: script },
    localStorage,
    window: {},
  });
  expect(document.documentElement.dataset.boardTheme).toBe("regatta");
  expect(document.documentElement.dataset.colorScheme).toBe("dark");
  expect(document.documentElement.dataset.reduceMotion).toBe("true");
  const onRecoverableError = vi.fn();
  const root = await act(async () => hydrateRoot(container, <App />, { onRecoverableError }));
  try {
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.boardTheme).toBe("regatta");
    expect(screen.getByText("dark true false")).toBeTruthy();
    expect(screen.getAllByText("reduced")).toHaveLength(2);
    expect(shouldReduceMotion()).toBe(true);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it("uses one motion listener, follows system changes and keeps the in-app switch independent", () => {
  const add = vi.spyOn(motion, "addEventListener");
  const remove = vi.spyOn(motion, "removeEventListener");
  const view = render(<App />);
  expect(screen.getAllByText("full")).toHaveLength(2);
  expect(add).toHaveBeenCalledOnce();
  act(() => {
    dark.matches = true;
    dark.dispatchEvent(new window.Event("change"));
    motion.matches = true;
    motion.dispatchEvent(new window.Event("change"));
  });
  expect(screen.getByText("dark false true")).toBeTruthy();
  expect(screen.getAllByText("reduced")).toHaveLength(2);
  expect(shouldReduceMotion()).toBe(true);
  act(() => {
    reducedMotion.set("true");
    motion.matches = false;
    motion.dispatchEvent(new window.Event("change"));
  });
  expect(localStorage.getItem("compositions.reduce-motion-enabled")).toBe("true");
  expect(document.documentElement.dataset.reduceMotion).toBe("true");
  expect(shouldReduceMotion()).toBe(true);
  act(() => {
    reducedMotion.set("false");
  });
  expect(document.documentElement.dataset.reduceMotion).toBe("false");
  expect(screen.getAllByText("full")).toHaveLength(2);
  view.unmount();
  expect(remove).toHaveBeenCalledOnce();
});

it("syncs changes and cleared storage from another tab", () => {
  render(<App />);
  act(() => {
    for (const [key, value] of Object.entries({
      "compositions.board-theme": "solstice",
      theme: "dark",
      "compositions.reduce-motion-enabled": "true",
      "compositions.game-sounds-enabled": "false",
    })) {
      localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    }
  });
  expect(document.documentElement.dataset.boardTheme).toBe("solstice");
  expect(screen.getByText("dark true false")).toBeTruthy();
  expect(shouldReduceMotion()).toBe(true);
  act(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null, storageArea: localStorage }));
  });
  expect(screen.getByText("light false true")).toBeTruthy();
  expect(document.documentElement.dataset.boardTheme).toBe("tide");
  expect(document.documentElement.dataset.colorScheme).toBe("system");
  expect(document.documentElement.dataset.reduceMotion).toBe("false");
  expect(shouldReduceMotion()).toBe(false);
});

it("applies changes for the current page when browser storage is blocked", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<App />);
  act(() => {
    colorScheme.set("dark");
    reducedMotion.set("true");
    gameSounds.set("false");
  });
  expect(screen.getByText("dark true false")).toBeTruthy();
  expect(screen.getAllByText("reduced")).toHaveLength(2);
  expect(document.documentElement.dataset.colorScheme).toBe("dark");
});
