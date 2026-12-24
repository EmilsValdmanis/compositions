// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "bun:test";
import { Calendar } from "#/components/ui/calendar";

afterEach(cleanup);

it("uses unique compact weekday labels in both game languages", () => {
  const view = render(<Calendar locale="lv-LV" weekStartsOn={1} />);
  const labels = () => view.getAllByRole("columnheader").map((cell) => cell.textContent);
  expect(labels()).toEqual(["P", "O", "T", "C", "Pk", "S", "Sv"]);
  view.rerender(<Calendar locale="en" weekStartsOn={1} />);
  expect(labels()).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]);
});
