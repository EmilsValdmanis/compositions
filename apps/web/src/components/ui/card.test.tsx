// @vitest-environment jsdom

import { afterEach, expect, it } from "bun:test";
import { cleanup, render } from "@testing-library/react";
import { applyUtilityStyles } from "#/test/utility-styles";
import { Card } from "./card";

afterEach(cleanup);

it("reserves the panel shadow for default cards", async () => {
  const view = render(
    <>
      <Card>Panel</Card>
      <Card variant="raised">Rule</Card>
      <Card variant="secondary">Summary</Card>
      <Card variant="outline">Chart</Card>
    </>,
  );
  const edge = "rgb(102, 51, 153)";
  view.container.style.setProperty("--edge", edge);
  view.container.style.setProperty("--border", "teal");
  await applyUtilityStyles(...view.container.children);

  const shadow = (label: string) => getComputedStyle(view.getByText(label)).boxShadow;
  expect(shadow("Panel")).toContain(edge);
  expect(shadow("Rule")).not.toContain(edge);
  expect(shadow("Summary")).not.toContain(edge);
  expect(shadow("Chart")).not.toContain(edge);
});
