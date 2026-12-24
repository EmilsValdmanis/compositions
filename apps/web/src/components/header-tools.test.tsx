// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "bun:test";
import { HeaderTarget, HeaderTools } from "./header-tools";

afterEach(cleanup);

it("keeps tools out of the board while the app header mounts", () => {
  const header = document.createElement("div");
  const board = (target: HTMLDivElement | null) => (
    <HeaderTarget value={target}>
      <HeaderTools>
        <button>Results</button>
      </HeaderTools>
    </HeaderTarget>
  );
  const view = render(board(null));
  expect(view.container.childElementCount).toBe(0);

  view.rerender(board(header));
  expect(view.container.childElementCount).toBe(0);
  expect(header.textContent).toBe("Results");

  view.rerender(board(null));
  expect(header.childElementCount).toBe(0);
  expect(view.container.childElementCount).toBe(0);
});

it("renders tools inline without an app header", () => {
  const view = render(<HeaderTools>Round 1</HeaderTools>);
  expect(view.container.textContent).toBe("Round 1");
});
