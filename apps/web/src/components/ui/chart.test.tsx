// @vitest-environment jsdom
import { expect, it } from "bun:test";
import { fireEvent, render } from "@testing-library/react";
import { Chart, chartCeiling } from "./chart";

const series = [
  { label: "New", color: "blue", values: [2, 0, 6] },
  { label: "Returning", color: "green", values: [2, 1, 7] },
];
const labels = ["12", "13", "14"].map((day) => ({ short: day, full: day + " Dec 2026" }));

it("scales each chart by its own high point with whole number ticks", () => {
  expect(chartCeiling(series, true)).toBe(16);
  expect(chartCeiling(series, false)).toBe(8);
  expect(chartCeiling([], false)).toBe(4);
});
it("makes all days and series accessible with a keyboard and handles a change of period", () => {
  const view = render(<Chart title="Players" mode="stack" labels={labels} series={series} />);
  const scrubber = view.getByRole("slider", { name: "Players" });
  expect(scrubber.getAttribute("aria-valuetext")).toBe("14 Dec 2026, New 6, Returning 7");
  fireEvent.change(scrubber, { target: { value: "1" } });
  expect(scrubber.getAttribute("aria-valuetext")).toBe("13 Dec 2026, New 0, Returning 1");
  expect(view.container.querySelectorAll("path")).toHaveLength(2);
  view.rerender(
    <Chart
      title="Players"
      mode="line"
      labels={labels.slice(0, 1)}
      series={series.map((s) => ({ ...s, values: s.values.slice(0, 1) }))}
    />,
  );
  expect(scrubber.getAttribute("aria-valuetext")).toBe("12 Dec 2026, New 2, Returning 2");
  expect(view.container.querySelectorAll("circle")).toHaveLength(2);
  view.unmount();
});
