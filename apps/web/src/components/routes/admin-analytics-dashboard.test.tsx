// @vitest-environment jsdom

import "#/test/popovers";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test";
import type { AdminAnalyticsRange } from "@compositions/protocol/http";

const { DateRangePicker, defaultDateRange } =
  await import("#/components/routes/admin-analytics-dashboard");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-08-12T12:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DateRangePicker", () => {
  it("defaults to the complete current month", () => {
    expect(defaultDateRange()).toEqual({ from: "2026-08-01", to: "2026-08-31" });
  });

  it("replaces an unfinished custom range when a preset is selected", () => {
    const onChange = vi.fn<(value: AdminAnalyticsRange) => void>();

    render(
      <DateRangePicker value={{ from: "2026-08-01", to: "2026-08-31" }} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Aug 1, 2026/ }));
    const selectDay = (day: number) =>
      fireEvent.click(
        screen.getByRole("gridcell", { name: new RegExp("August " + day + ", 2026") }),
      );
    selectDay(3);
    fireEvent.click(screen.getByRole("button", { name: "This week" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: "2026-08-10", to: "2026-08-16" });
    selectDay(18);
    expect(onChange).toHaveBeenCalledTimes(1);
    selectDay(20);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-08-18", to: "2026-08-20" });
  });
});
