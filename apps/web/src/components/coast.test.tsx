// @vitest-environment jsdom

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "bun:test";
import { Coast, selectBoardTheme } from "#/components/coast";
import { boardTheme } from "#/lib/preferences";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  boardTheme.set("tide");
});

it("keeps the original scene visible when a superseded download finishes first", async () => {
  const first = Promise.withResolvers<void>();
  const last = Promise.withResolvers<void>();
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      naturalWidth = 720;
      decode() {
        return this.src.endsWith("coral.webp") ? first.promise : last.promise;
      }
    },
  );
  const { container } = render(<Coast />);
  const coast = container.querySelector(".coast")!;
  vi.stubGlobal("getComputedStyle", (layer: Element) => ({
    backgroundImage: layer === coast ? `url("/${boardTheme.get().value}.webp")` : "none",
  }));
  selectBoardTheme("coral");
  const previous = coast.firstElementChild as HTMLElement;
  expect(previous.style.backgroundImage).toContain("tide.webp");
  const fade = { onfinish: () => {} };
  const animate = vi.fn(() => fade);
  Object.assign(previous, { animate });

  selectBoardTheme("solstice");
  await act(async () => first.resolve());
  expect(animate).not.toHaveBeenCalled();
  expect(previous.isConnected).toBe(true);

  await act(async () => last.resolve());
  expect(animate).toHaveBeenCalledTimes(1);
  fade.onfinish();
  expect(previous.isConnected).toBe(false);
  expect(boardTheme.get().value).toBe("solstice");
});
